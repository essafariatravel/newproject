import io
import os
import unittest
from contextlib import ExitStack
from email.message import Message
from unittest.mock import patch
from urllib import request
from urllib.error import HTTPError
from urllib.response import addinfourl

from scripts.workers import vfs_china_passport_ocr as worker


PREVIEW = "https://newproject-git-feature-vfs-c-72c740-essafaria-travel-s-projects.vercel.app"
QUEUE = "/api/integrations/vfs-china/ocr?action=queue"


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
