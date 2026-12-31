# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

"""Text extraction for uploaded documents, done in memory (no temp files)."""

import io
import zipfile
from pathlib import PurePath

import docx
from pypdf import PdfReader

from app.normalize import normalize

SUPPORTED_EXTENSIONS = {".txt", ".md", ".pdf", ".docx"}
MAX_DOCX_BYTES = 20_000_000  # uncompressed


class FileError(ValueError):
    pass


def extract_text(filename: str, data: bytes, max_chars: int) -> str:
    """Return the document's text. A PDF may stop early, but never at or under `max_chars`."""
    ext = PurePath(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise FileError("Unsupported file type. Upload a PDF, DOCX, TXT or MD file.")
    try:
        if ext == ".pdf":
            text = _pdf_text(data, max_chars)
        elif ext == ".docx":
            _check_docx_size(data)
            document = docx.Document(io.BytesIO(data))
            text = "\n".join(p.text for p in document.paragraphs)
        else:
            text = _decode(data)
    except FileError:
        raise
    except Exception as exc:
        raise FileError(f"Couldn't read {ext[1:].upper()} file. Is it corrupted?") from exc
    return text.strip()


def _pdf_text(data: bytes, max_chars: int) -> str:
    pages, length = [], 0
    for page in PdfReader(io.BytesIO(data)).pages:
        pages.append(page.extract_text() or "")
        # Measured as the length check will see it, so invisible characters don't count.
        length += len(normalize(pages[-1])[0].strip())
        if length > max_chars:
            break
    return "\n\n".join(pages)


def _check_docx_size(data: bytes) -> None:
    """Unzip in bounded chunks and count, to stop zip bombs before python-docx loads them."""
    total = 0
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for info in archive.infolist():
            # Other codecs can't be decompressed in bounded chunks, and Word doesn't use them.
            if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                raise FileError("Couldn't read DOCX file. Is it corrupted?")
            info.file_size = MAX_DOCX_BYTES + 100_000  # the declared size is attacker-controlled
            with archive.open(info) as member:
                while chunk := member.read(65536):
                    total += len(chunk)
                    if total > MAX_DOCX_BYTES:
                        raise FileError("That DOCX file is too large to read once unzipped.")


def _decode(data: bytes) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace")
