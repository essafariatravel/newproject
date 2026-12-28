"""Pipe one in-memory test specimen to the same native OCR implementation."""
from pathlib import Path
import sys

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    from scripts.workers.vfs_china_passport_ocr import ocr_document, MAX_FILE
    specimen = sys.stdin.buffer.read(MAX_FILE + 1)
    sys.stdout.buffer.write(ocr_document(specimen, "application/pdf").encode("utf8"))
