import base64
import hashlib
import hmac
import time
import io
import contextlib
import json
import os
import struct
import subprocess
import tempfile
import unittest
import zlib
from contextlib import ExitStack
from email.message import Message
from pathlib import Path
from unittest.mock import patch
from urllib import request
from urllib.error import HTTPError
from urllib.response import addinfourl

from scripts.workers import vfs_china_passport_ocr as worker


PREVIEW = "https://newproject-git-feature-vfs-c-72c740-essafaria-travel-s-projects.vercel.app"
QUEUE = "/api/integrations/vfs-china/ocr?action=queue"
SYNTHETIC_DOCUMENT = '00000000-0000-4000-a000-000000000041'
OTHER_DOCUMENT = '00000000-0000-4000-a000-000000000042'
PNG_HEADER = b'\x89PNG\r\n\x1a\n'


def png_pixel(value):
    def chunk(name, data):
        return struct.pack('>I', len(data)) + name + data + struct.pack('>I', zlib.crc32(name + data))

    header = struct.pack('>IIBBBBB', 1, 1, 8, 0, 0, 0, 0)
    return PNG_HEADER + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(bytes((0, value)))) + chunk(b'IEND', b'')


class OcrTransportTests(unittest.TestCase):
    def setUp(self):
        self.attempts = []
        self.responses = [(200, None)]
        attempts = self.attempts
        responses = self.responses

        class ScriptedHttpsHandler(request.BaseHandler):
            def https_open(self, req):
                attempts.append(req)
                status, location = responses.pop(0)
                headers = Message()
                headers['Content-Type'] = 'application/json'
                if location is not None:
                    headers['Location'] = location
                response = addinfourl(io.BytesIO(b'{"documents":[]}'), headers, req.full_url, status)
                response.msg = str(status)
                return response

        contexts = ExitStack()
        self.addCleanup(contexts.close)
        contexts.enter_context(patch.object(request, 'HTTPSHandler', ScriptedHttpsHandler))
        contexts.enter_context(patch.object(request, '_opener', None))
        contexts.enter_context(patch.dict(os.environ, {
            'VISA_OS_URL': PREVIEW + '/',
            'VFS_CHINA_OCR_HMAC_SECRET': 'test-only-' * 5,
            'VERCEL_OIDC_TOKEN': 'synthetic-oidc-fixture',
        }, clear=True))

    def test_unapproved_https_origin_is_refused_before_signing_or_request(self):
        os.environ['VISA_OS_URL'] = 'https://example.invalid'

        with self.assertRaises(RuntimeError):
            worker.request('GET', QUEUE)

        self.assertEqual(self.attempts, [])

    def test_redirect_is_refused_before_a_second_request(self):
        self.responses[:] = [(302, PREVIEW + '/redirected'), (200, None)]

        with self.assertRaises(HTTPError) as stopped:
            worker.request('GET', QUEUE)

        stopped.exception.close()
        self.assertEqual(stopped.exception.code, 302)
        self.assertEqual([req.full_url for req in self.attempts], [PREVIEW + QUEUE])

    def test_queue_at_approved_alias_keeps_its_authentication_headers(self):
        data, mime = worker.request('GET', QUEUE)

        self.assertEqual(data, b'{"documents":[]}')
        self.assertEqual(mime, 'application/json')
        self.assertEqual(len(self.attempts), 1)
        self.assertEqual(self.attempts[0].full_url, PREVIEW + QUEUE)
        headers = {name.lower(): value for name, value in self.attempts[0].header_items()}
        self.assertIn('x-vfs-signature', headers)
        self.assertEqual(headers['x-vercel-trusted-oidc-idp-token'], 'synthetic-oidc-fixture')


class OcrDocumentTests(unittest.TestCase):
    def test_extra_pdf_page_is_rejected_before_any_text_can_be_used(self):
        def fake_raster(command, document, timeout):
            self.assertEqual(command[0], "pdftoppm")
            requested = int(command[command.index("-l") + 1])
            return png_pixel(64) * min(requested, 3)

        with patch.object(worker, "_run", side_effect=fake_raster), self.assertRaises(RuntimeError):
            worker._rasterized_pages(b"%PDF-synthetic-three-page")

    def test_no_ocr_suffix_is_silently_discarded(self):
        with patch.object(worker, "_run", return_value=b"A" * (worker.MAX_TEXT + 1)), self.assertRaises(RuntimeError):
            worker.ocr_document(png_pixel(64), "image/png")

    def test_two_pdf_pages_are_processed_through_pipes_without_document_files(self):
        fixture = b'%PDF-1.4 TEST FIXTURE'
        first_page, second_page = png_pixel(64), png_pixel(128)
        supplied_images = []

        with tempfile.TemporaryDirectory(prefix='vfs-ocr-unit-') as scratch:
            def native_tool(command, **kwargs):
                self.assertFalse(list(Path(scratch).iterdir()), 'OCR must never place a document in the temporary directory')
                if command[0] == 'pdftoppm':
                    self.assertEqual(kwargs.get('input'), fixture)
                    self.assertEqual(command[-1], '-')
                    return subprocess.CompletedProcess(command, 0, stdout=first_page + second_page)
                self.assertEqual(command[:3], ['tesseract', 'stdin', 'stdout'])
                supplied_images.append(kwargs.get('input'))
                return subprocess.CompletedProcess(command, 0, stdout=b'SYNTHETIC\n')

            with patch.object(tempfile, 'tempdir', scratch), patch.object(subprocess, 'run', side_effect=native_tool):
                text = worker.ocr_document(fixture, 'application/pdf')

        self.assertEqual(supplied_images, [first_page, first_page, second_page, second_page])
        self.assertEqual(text.count('SYNTHETIC'), 4)

    def test_native_ocr_gets_required_paths_but_no_worker_credentials(self):
        fixture = png_pixel(50)
        environment = {
            'VFS_CHINA_OCR_HMAC_SECRET': 'not-for-native-tools',
            'VERCEL_OIDC_TOKEN': 'not-for-native-tools',
            'DATABASE_URL': 'not-for-native-tools',
            'PATH': 'fixture-path',
        }

        def native_tool(command, **kwargs):
            self.assertEqual(kwargs.get('input'), fixture)
            child_env = kwargs.get('env', {})
            self.assertEqual(child_env.get('PATH'), 'fixture-path')
            self.assertFalse(set(child_env) & {'VFS_CHINA_OCR_HMAC_SECRET', 'VERCEL_OIDC_TOKEN', 'DATABASE_URL'})
            return subprocess.CompletedProcess(command, 0, stdout=b'SYNTHETIC\n')

        with patch.dict(os.environ, environment, clear=True), patch.object(subprocess, 'run', side_effect=native_tool):
            self.assertIn('SYNTHETIC', worker.ocr_document(fixture, 'image/png'))

    def test_incomplete_poppler_image_is_rejected_before_tesseract(self):
        fixture = b'%PDF-1.4 TEST FIXTURE'

        def native_tool(command, **kwargs):
            self.assertEqual(command[0], 'pdftoppm')
            return subprocess.CompletedProcess(command, 0, stdout=png_pixel(64)[:-4])

        with patch.object(subprocess, 'run', side_effect=native_tool):
            with self.assertRaisesRegex(RuntimeError, 'Invalid Poppler PNG stream'):
                worker.ocr_document(fixture, 'application/pdf')


class OcrPilotScopeTests(unittest.TestCase):
    def run_submission(self, response):
        steps = [
            (json.dumps({"documents": [{"id": SYNTHETIC_DOCUMENT, "mime": "application/pdf"}]}).encode(), "application/json"),
            (b"%PDF-1.4 SYNTHETIC", "application/pdf"),
            (json.dumps(response).encode(), "application/json"),
        ]
        stdout, stderr = io.StringIO(), io.StringIO()
        with patch.dict(os.environ, {"VFS_CHINA_OCR_TEST_DOCUMENT_ID": SYNTHETIC_DOCUMENT}, clear=True), \
                patch.object(worker, "request", side_effect=steps) as calls, \
                patch.object(worker, "ocr_document", return_value="SYNTHETIC TEST ONLY"), \
                contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            status = worker.main()
        self.assertEqual(calls.call_count, 3)
        self.assertNotIn("SYNTHETIC", stdout.getvalue() + stderr.getvalue())
        self.assertNotIn(SYNTHETIC_DOCUMENT, stdout.getvalue() + stderr.getvalue())
        return status, json.loads(stdout.getvalue().removeprefix("OCR summary: "))

    def test_counts_new_evidence_replay_and_review_separately(self):
        for outcome, key in [("RECORDED", "recorded"), ("UNCHANGED", "unchanged"), ("REVIEW_REQUIRED", "review")]:
            with self.subTest(outcome=outcome):
                status, counters = self.run_submission({"outcome": outcome})
                self.assertEqual(status, 0)
                self.assertEqual(counters[key], 1)
                self.assertEqual(sum(counters.values()), 1)

    def test_unknown_or_malformed_receipt_fails_closed(self):
        for response in [[], None, {}, {"outcome": "UNEXPECTED"}, {"outcome": []}]:
            with self.subTest(response=response):
                status, counters = self.run_submission(response)
                self.assertEqual(status, 1)
                self.assertEqual(counters["error"], 1)
                self.assertEqual(sum(counters.values()), 1)

    def test_missing_synthetic_document_stops_before_connecting(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(worker, 'request') as request_mock:
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(worker.main(), 1)

        request_mock.assert_not_called()

    def test_rejects_every_download_when_queue_contains_another_document(self):
        queue = {'documents': [
            {'id': SYNTHETIC_DOCUMENT, 'mime': 'application/pdf'},
            {'id': OTHER_DOCUMENT, 'mime': 'application/pdf'},
        ]}
        environment = {'VFS_CHINA_OCR_TEST_DOCUMENT_ID': SYNTHETIC_DOCUMENT}
        with patch.dict(os.environ, environment, clear=True):
            with patch.object(worker, 'request', return_value=(json.dumps(queue).encode(), 'application/json')) as request_mock:
                with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
                    self.assertEqual(worker.main(), 1)

        request_mock.assert_called_once_with('GET', QUEUE)


class ProductionPilotTests(unittest.TestCase):
    def setUp(self):
        self.pdf = b"%PDF-1.4\n" + b"EXAMPLE" * 32 + b"\n%%EOF\n"
        self.key = hashlib.sha256(b"SYNTHETIC HMAC TEST").hexdigest().encode()
        self.doc = {"id": SYNTHETIC_DOCUMENT, "mime": "application/pdf"}
        self.policy = {"documentId": SYNTHETIC_DOCUMENT,
                       "documentSha256": hashlib.sha256(self.pdf).hexdigest(),
                       "digest": hashlib.sha256(b"Example only").hexdigest(),
                       "startsAt": int(time.time()) - 60, "expiresAt": int(time.time()) + 600,
                       "ocr": "verify", "mode": "dry-run"}
        self.requests = []
        self.responses = []
        context = ExitStack()
        self.addCleanup(context.close)
        requests, responses = self.requests, self.responses

        class LocalHandler(request.BaseHandler):
            def https_open(self, req):
                requests.append(req)
                status, data, mime = responses.pop(0)
                headers = Message()
                headers["Content-Type"] = mime
                if status == 302:
                    headers["Location"] = "https://example.invalid/not-permitted"
                response = addinfourl(io.BytesIO(data), headers, req.full_url, status)
                response.msg = str(status)
                return response

        context.enter_context(patch.object(request, "HTTPSHandler", LocalHandler))
        context.enter_context(patch.dict(os.environ, {}, clear=True))
        self.ocr = context.enter_context(patch.object(worker, "ocr_document", return_value="SYNTHETIC OCR OUTPUT"))

    def answers(self, outcome="VERIFIED_DRY_RUN", data=None):
        self.responses[:] = [(200, json.dumps({"documents": [self.doc]}).encode(), "application/json"),
                             (200, data or self.pdf, "application/pdf"),
                             (200, json.dumps({"outcome": outcome}).encode(), "application/json")]

    def run_case(self, **changes):
        return worker.run_pilot({**self.policy, **changes}, self.key, lambda: "fictional.jwt.private")

    def test_exact_request_signatures_and_phase(self):
        self.answers()
        self.assertEqual(self.run_case(), "VERIFIED_DRY_RUN")
        self.assertEqual(len(self.requests), 3)
        for req in self.requests:
            headers = {k.lower(): v for k, v in req.header_items()}
            self.assertEqual(req.host, "visa.essafariavoyages.com")
            self.assertEqual(headers.get("authorization"), "Bearer fictional.jwt.private")
            self.assertNotIn("x-vercel-trusted-oidc-idp-token", headers)
            self.assertEqual(headers.get("x-vfs-pilot"), self.policy["digest"])
            data = "\n".join(("vfs-pilot-v1", self.policy["digest"], headers["x-vfs-timestamp"],
                              req.get_method(), req.selector, base64.b64encode(req.data or b"").decode()))
            self.assertEqual(headers["x-vfs-signature"], hmac.new(self.key, data.encode(), hashlib.sha256).hexdigest())
        for result in ("RECORDED", "UNCHANGED"):
            self.answers(result)
            self.assertEqual(self.run_case(ocr="record"), result)
        self.answers("RECORDED")
        with self.assertRaises(RuntimeError):
            self.run_case()

    def test_declines_expired_mixed_and_legacy_configuration_before_network(self):
        for change in ({"startsAt": int(time.time()) + 300}, {"expiresAt": 1}, {"mode": "auto"},
                       {"digest": "oops"}, {"documentId": "74e68ef1-aa88-47b5-8256-5e022636c51e"},
                       {"endpoint": "https://example.invalid"}, {"ocr": "other"}):
            with self.subTest(field=next(iter(change))), self.assertRaises((ValueError, RuntimeError)):
                self.run_case(**change)
        with patch.dict(os.environ, {"VFS_CHINA_OCR_TEST_DOCUMENT_ID": OTHER_DOCUMENT}), self.assertRaises(RuntimeError):
            self.run_case()
        self.assertEqual(self.requests, [])

    def test_stops_before_parsing_a_different_document_or_following_a_redirect(self):
        self.answers(data=b"%PDF-1.4 other")
        with self.assertRaises(RuntimeError):
            self.run_case()
        self.ocr.assert_not_called()
        self.assertEqual(len(self.requests), 2)
        self.responses[:] = [(302, b"", "text/html")]
        with self.assertRaises(HTTPError) as refused:
            self.run_case()
        refused.exception.close()
        self.assertEqual(len(self.requests), 3)
        self.responses[:] = [(200, json.dumps({"documents": [self.doc, self.doc]}).encode(), "application/json")]
        with self.assertRaises(RuntimeError):
            self.run_case()
        self.assertEqual(len(self.requests), 4)

    def test_empty_queue_is_distinct_from_new_evidence(self):
        self.responses[:] = [(200, b'{"documents":[]}', "application/json")]
        self.assertEqual(self.run_case(), "EMPTY")
        self.assertEqual(len(self.requests), 1)
        self.ocr.assert_not_called()
