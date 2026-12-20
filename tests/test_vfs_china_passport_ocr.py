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
