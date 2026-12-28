#!/usr/bin/env python3
"""ESSAFARIA VISA OS — zero-cloud-API passport OCR worker.

Requires locally installed Tesseract OCR (English) and Poppler pdftoppm.
Fetches only undetermined China passports from a PRIVATE HMAC-protected API.
Passes documents and OCR output through pipes. Run on a trusted workstation
with encrypted local disk, including its temporary and paging volumes.

The restricted pilot is called only by the checked Debian launcher. Its
credential is supplied in memory. The CLI remains limited to Preview.

Preview configuration via environment (never commit secrets):
  VISA_OS_URL=<approved VFS Preview alias below>
  VFS_CHINA_OCR_HMAC_SECRET=<same value configured in Preview>
  VFS_CHINA_OCR_TEST_DOCUMENT_ID=<exact synthetic fixture UUID configured in Preview>
  VERCEL_OIDC_TOKEN=<short-lived token from an approved Preview identity>
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import subprocess
import sys
import time
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.error import HTTPError
from uuid import UUID

PREVIEW_ORIGIN = "https://newproject-git-feature-vfs-c-72c740-essafaria-travel-s-projects.vercel.app"
ROUTE = "/api/integrations/vfs-china/ocr"
MAX_FILE = 2 * 1024 * 1024
MAX_TEXT = 80_000
API_TIMEOUT = 30
MAX_PAGES = 2
MAX_RASTER_DIMENSION = 3000
MAX_RASTER_BYTES = 64 * 1024 * 1024
PNG_HEADER = b"\x89PNG\r\n\x1a\n"
NATIVE_TOOL_ENVIRONMENT = {
    "APPDATA", "FONTCONFIG_FILE", "FONTCONFIG_PATH", "HOME", "LANG", "LC_ALL", "LC_CTYPE",
    "LOCALAPPDATA", "PATH", "SYSTEMROOT", "TEMP", "TESSDATA_PREFIX", "TMP", "TMPDIR",
    "USERPROFILE", "WINDIR", "XDG_CACHE_HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME",
}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request(method: str, path: str, payload: dict | None = None) -> tuple[bytes, str]:
    root = os.environ.get("VISA_OS_URL", "").rstrip("/")
    secret = os.environ.get("VFS_CHINA_OCR_HMAC_SECRET", "")
    oidc_token = os.environ.get("VERCEL_OIDC_TOKEN", "").strip()
    if root != PREVIEW_ORIGIN or len(secret) < 40 or not oidc_token:
        raise RuntimeError("Missing approved VFS Preview alias or worker credentials")
    body = json.dumps(payload, separators=(",", ":")).encode("utf-8") if payload is not None else b""
    timestamp = str(int(time.time() * 1000))
    canonical = f"{timestamp}\n{method}\n{path}\n{base64.b64encode(body).decode('ascii')}"
    signature = hmac.new(secret.encode("utf-8"), canonical.encode("utf-8"), hashlib.sha256).hexdigest()
    headers = {
        "x-vfs-timestamp": timestamp,
        "x-vfs-signature": signature,
        "x-vercel-trusted-oidc-idp-token": oidc_token,
        "Content-Type": "application/json" if method == "POST" else "application/octet-stream",
    }
    req = Request(root + path, data=body if method == "POST" else None, method=method, headers=headers)
    with build_opener(NoRedirect()).open(req, timeout=API_TIMEOUT) as response:
        if response.geturl() != req.full_url:
            raise RuntimeError("Unexpected OCR endpoint URL")
        data = response.read(MAX_FILE + 200_000)
        if len(data) > MAX_FILE + 150_000:
            raise RuntimeError("OCR response over limit")
        mime = response.headers.get("Content-Type", "")
        if (method == "POST" or path == ROUTE + "?action=queue") and "application/json" not in mime.lower():
            raise RuntimeError("OCR endpoint returned non-JSON content (check Vercel Authentication)")
        return data, mime


def _run(command: list[str], data: bytes, timeout: int) -> bytes:
    environment = {k: v for k, v in os.environ.items() if k.upper() in NATIVE_TOOL_ENVIRONMENT}
    environment["OMP_THREAD_LIMIT"] = "2"
    result = subprocess.run(command, input=data, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, env=environment, timeout=timeout, check=False)
    if result.returncode != 0:
        raise RuntimeError("OCR tool returned a nonzero exit code")
    return result.stdout


def _rasterized_pages(pdf: bytes) -> list[bytes]:
    # Without an output filename, Poppler writes concatenated PNG pages to stdout.
    # Render one sentinel page so a longer passport file is rejected in full.
    stream = _run(["pdftoppm", "-f", "1", "-l", str(MAX_PAGES + 1), "-r", "250",
                   "-scale-to", str(MAX_RASTER_DIMENSION), "-png", "-"], pdf, timeout=80)
    if not stream or len(stream) > MAX_RASTER_BYTES:
        raise RuntimeError("Empty or oversized Poppler output")

    pages = []
    offset = 0
    while offset < len(stream):
        if len(pages) == MAX_PAGES or not stream.startswith(PNG_HEADER, offset):
            raise RuntimeError("Invalid Poppler PNG stream")
        start = offset
        offset += len(PNG_HEADER)
        while True:
            if offset + 12 > len(stream):
                raise RuntimeError("Invalid Poppler PNG stream")
            size = int.from_bytes(stream[offset:offset + 4], "big")
            kind = stream[offset + 4:offset + 8]
            offset += 12 + size  # length, type, data, CRC
            if offset > len(stream):
                raise RuntimeError("Invalid Poppler PNG stream")
            if kind == b"IEND":
                if size != 0:
                    raise RuntimeError("Invalid Poppler PNG stream")
                pages.append(stream[start:offset])
                break
    return pages


def ocr_document(binary: bytes, mime: str) -> str:
    if not binary or len(binary) > MAX_FILE:
        raise RuntimeError("Invalid or oversized passport document")
    if mime == "application/pdf" and not binary.startswith(b"%PDF-"):
        raise RuntimeError("PDF magic bytes mismatch")
    if mime == "image/png" and not binary.startswith(PNG_HEADER):
        raise RuntimeError("PNG magic bytes mismatch")
    if mime == "image/jpeg" and not binary.startswith(b"\xff\xd8\xff"):
        raise RuntimeError("JPEG magic bytes mismatch")
    if mime not in ("image/jpeg", "image/png", "image/webp", "application/pdf"):
        raise RuntimeError("Unsupported passport file type")

    pages = _rasterized_pages(binary) if mime == "application/pdf" else [binary]
    output = []
    for page in pages:
        for psm in ("6", "11"):
            recognized = _run(["tesseract", "stdin", "stdout", "-l", "eng", "--psm", psm], page, timeout=60)
            text = recognized.decode("utf-8", errors="replace")
            if len(text) > 40_000:
                raise RuntimeError("OCR pass exceeds safe text limit")
            if text.strip():
                output.append(text)
    result = "\n".join(output)
    if len(result) > MAX_TEXT:
        raise RuntimeError("OCR result exceeds safe text limit")
    return result


PILOT_ORIGIN = "https://visa.essafariavoyages.com"
PILOT_FIELDS = {"mode", "ocr", "digest", "documentId", "documentSha256", "startsAt", "expiresAt"}


def check_pilot(profile: dict) -> None:
    if (not isinstance(profile, dict) or set(profile) != PILOT_FIELDS
            or any(k in os.environ for k in ("VISA_OS_URL", "VFS_CHINA_OCR_TEST_DOCUMENT_ID",
                                             "VFS_CHINA_OCR_HMAC_SECRET", "VERCEL_OIDC_TOKEN"))
            or profile["mode"] not in ("dry-run", "one-certificate")
            or profile["ocr"] not in ("verify", "record")
            or (profile["mode"] == "one-certificate" and profile["ocr"] != "verify")
            or not all(isinstance(profile[k], str) and re.fullmatch(r"[0-9a-f]{64}", profile[k])
                       for k in ("digest", "documentSha256"))
            or not isinstance(profile["documentId"], str)
            or str(UUID(profile["documentId"])) != profile["documentId"]
            or profile["documentId"] == "74e68ef1-aa88-47b5-8256-5e022636c51e"
            or profile["documentSha256"] == "f9289118e0849b534e097a6ea661375b74e570a8679048a261dc28b8b0ee2d66"
            or not all(type(profile[k]) is int for k in ("startsAt", "expiresAt"))
            or not profile["startsAt"] <= time.time() < profile["expiresAt"] <= profile["startsAt"] + 86400):
        raise RuntimeError("OCR pilot closed")


def run_pilot(profile: dict, key: bytes, identity, *, queue_only: bool = False) -> str:
    """Private entry point for the authorized Debian job. No CLI activation."""
    check_pilot(profile)
    if not isinstance(key, bytes) or not re.fullmatch(rb"[a-f0-9]{64}", key):
        raise RuntimeError("Invalid pilot credential")
    doc = profile["documentId"]
    queue_path = ROUTE + "?action=queue"
    file_path = ROUTE + "?action=file&documentId=" + doc

    def signed(path, payload=None):
        check_pilot(profile)
        token = identity()
        if not isinstance(token, str) or len(token) > 12000 or not re.fullmatch(r"[\w-]+\.[\w-]+\.[\w-]+", token, re.ASCII):
            raise RuntimeError("Invalid job identity")
        check_pilot(profile)
        method = "POST" if payload is not None else "GET"
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8") if payload is not None else b""
        if len(body) > 100000:
            raise RuntimeError("OCR payload over limit")
        now = str(int(time.time() * 1000))
        canonical = "\n".join(("vfs-pilot-v1", profile["digest"], now, method, path,
                               base64.b64encode(body).decode("ascii")))
        headers = {"Authorization": "Bearer " + token, "x-vfs-timestamp": now,
                   "x-vfs-pilot": profile["digest"],
                   "x-vfs-signature": hmac.new(key, canonical.encode("ascii"), hashlib.sha256).hexdigest(),
                   "Content-Type": "application/json" if payload else "application/octet-stream"}
        req = Request(PILOT_ORIGIN + path, data=body if payload is not None else None, method=method, headers=headers)
        limit = MAX_FILE if path == file_path else 16384
        with build_opener(NoRedirect()).open(req, timeout=API_TIMEOUT) as response:
            if response.geturl() != req.full_url or response.getcode() != 200:
                raise RuntimeError("Unexpected OCR target or response")
            content = response.read(limit + 1)
            mime = response.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
            expected = "application/pdf" if path == file_path else "application/json"
            if not content or len(content) > limit or mime != expected:
                raise RuntimeError("Invalid OCR response")
            return content if path == file_path else json.loads(content.decode("utf-8"))

    queue = signed(queue_path)
    if queue == {"documents": []}:
        return "EMPTY"
    if queue != {"documents": [{"id": doc, "mime": "application/pdf"}]} or profile["mode"] != "dry-run":
        raise RuntimeError("Unexpected pilot queue")
    if queue_only:
        if profile["ocr"] != "verify":
            raise RuntimeError("A recorded document returned to the queue")
        return "ALREADY_VERIFIED"
    pdf = signed(file_path)
    if not pdf.startswith(b"%PDF-") or hashlib.sha256(pdf).hexdigest() != profile["documentSha256"]:
        raise RuntimeError("Document integrity mismatch")
    check_pilot(profile)
    text = ocr_document(pdf, "application/pdf")
    if not 10 <= len(text) <= MAX_TEXT:
        raise RuntimeError("OCR requires review")
    response = signed(ROUTE, {"documentId": doc, "ocrText": text, "extractorVersion": "tesseract-local-v1"})
    allowed = ("VERIFIED_DRY_RUN",) if profile["ocr"] == "verify" else ("RECORDED", "UNCHANGED")
    if not isinstance(response, dict) or set(response) != {"outcome"} or response["outcome"] not in allowed:
        raise RuntimeError("Pilot receipt requires review")
    return response["outcome"]


def main() -> int:
    try:
        fixture_id = os.environ.get("VFS_CHINA_OCR_TEST_DOCUMENT_ID", "")
        if str(UUID(fixture_id)) != fixture_id:
            raise ValueError("Expected one canonical synthetic document UUID")
        raw, _ = request("GET", ROUTE + "?action=queue")
        payload = json.loads(raw.decode("utf-8"))
        queue = payload.get("documents") if isinstance(payload, dict) else None
        if not isinstance(queue, list) or len(queue) > 1 or any(
            not isinstance(item, dict) or item.get("id") != fixture_id for item in queue
        ):
            raise RuntimeError("OCR queue does not match the synthetic fixture")
        counters = {"recorded": 0, "unchanged": 0, "review": 0, "error": 0}
        if queue:
            stage = "download"
            try:
                path = ROUTE + "?action=file&documentId=" + fixture_id
                binary, mime = request("GET", path)
                mime = mime.split(";", 1)[0].strip().lower()
                stage = "local-ocr"
                text = ocr_document(binary, mime)
                if len(text) < 10:
                    counters["review"] += 1
                else:
                    stage = "submit-result"
                    response, _ = request("POST", ROUTE, {
                        "documentId": fixture_id, "ocrText": text,
                        "extractorVersion": "tesseract-local-v1",
                    })
                    receipt = json.loads(response.decode("utf-8"))
                    outcome = receipt.get("outcome") if isinstance(receipt, dict) else None
                    if outcome in ("RECORDED", "UNCHANGED"):
                        counters[outcome.lower()] += 1
                    elif outcome == "REVIEW_REQUIRED":
                        counters["review"] += 1
                    else:
                        raise RuntimeError("Unexpected OCR receipt")
            except (ValueError, KeyError, OSError, RuntimeError, subprocess.TimeoutExpired) as exc:
                counters["error"] += 1
                # Never print document IDs, OCR text, MRZ, secret headers or HTTP bodies.
                # Only report the failed phase, exception class, and HTTP status.
                if isinstance(exc, HTTPError):
                    print(f"OCR diagnostic: stage={stage}, type=HTTPError, status={exc.code}", file=sys.stderr)
                    exc.close()
                else:
                    print(f"OCR diagnostic: stage={stage}, type={type(exc).__name__}", file=sys.stderr)
        print("OCR summary:", json.dumps(counters, sort_keys=True))
        return 0 if counters["error"] == 0 else 1
    except HTTPError as exc:
        print(f"OCR worker unavailable: stage=queue, type=HTTPError, status={exc.code}", file=sys.stderr)
        exc.close()
        return 1
    except (OSError, RuntimeError, ValueError, KeyError) as exc:
        # No payloads, names, passport numbers, attachment contents or secrets.
        print("OCR worker unavailable:", type(exc).__name__, file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
