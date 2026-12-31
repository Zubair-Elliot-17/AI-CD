# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

"""Text extraction for uploaded documents, done in memory (no temp files)."""

import io
import re
import time
import zipfile
from pathlib import PurePath

import docx
from docx.table import Table, _Cell
from pypdf import PdfReader

from app.normalize import normalize

SUPPORTED_EXTENSIONS = {".txt", ".md", ".pdf", ".docx"}
MAX_DOCX_BYTES = 20_000_000  # uncompressed
MAX_DOCX_XML_BYTES = 5_000_000  # parsed into a tree, which costs far more than its size
# How a part starts if an XML parser could read it, whatever it is called.
_XML_STARTS = (b"<", b" ", b"\t", b"\r", b"\n", b"\0", b"\xef\xbb\xbf", b"\xfe\xff", b"\xff\xfe")
MAX_PDF_PAGES = 200
MAX_PDF_CONTENT_BYTES = 5_000_000  # decoded page content, all pages together
PDF_SECONDS = 10.0
_SENTENCE_END = re.compile("[.!?:][\"'\u201d\u2019\u00bb)\\]}]*$")


class FileError(ValueError):
    pass


def extract_text(filename: str, data: bytes, max_chars: int) -> str:
    """Return the document's text. A PDF may stop early, but never at or under `max_chars`."""
    ext = PurePath(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise FileError("Unsupported file type. Upload a PDF, DOCX, TXT or MD file.")
    try:
        if ext == ".pdf":
            text = unwrap_lines(_pdf_text(data, max_chars))
        elif ext == ".docx":
            _check_docx_size(data)
            text = "\n".join(_docx_lines(docx.Document(io.BytesIO(data))))
        else:
            text = _decode(data)
    except FileError:
        raise
    except Exception as exc:
        raise FileError(f"Couldn't read {ext[1:].upper()} file. Is it corrupted?") from exc
    return text.strip()


def _pdf_text(data: bytes, max_chars: int) -> str:
    reader_pages = PdfReader(io.BytesIO(data)).pages
    if len(reader_pages) > MAX_PDF_PAGES:
        raise FileError(f"That PDF is too long to read. The limit is {MAX_PDF_PAGES} pages.")
    too_complex = "That PDF is too complex to read. Paste the text instead."
    deadline = time.monotonic() + PDF_SECONDS

    def check_time(*_):
        if time.monotonic() > deadline:
            raise FileError(too_complex)

    pages, length, decoded = [], 0, 0
    for page in reader_pages:
        contents = page.get_contents()
        if contents is not None:  # an empty-looking ContentStream is falsy
            decoded += len(contents.get_data())
            if decoded > MAX_PDF_CONTENT_BYTES:
                raise FileError(too_complex)
        # shortcut: form XObjects escape the byte cap and are only timed, between operators,
        # so one huge form can overrun PDF_SECONDS; run extraction in a killable process if abused.
        text = page.extract_text(
            visitor_operand_before=check_time, visitor_operand_after=check_time
        )
        check_time()
        pages.append(_trim_lines(text or ""))
        # Measured as the length check will see it, so invisible characters don't count.
        length += len(normalize(pages[-1])[0].strip())
        if length > max_chars:
            break
    return "\n\n".join(pages)


def unwrap_lines(text: str) -> str:
    """Join lines a PDF wrapped mid-sentence. The browser engine follows the same rule."""
    lines = _trim_lines(text).split("\n")
    longest = max(map(len, lines))
    out = [lines[0]]
    for line, following in zip(lines, lines[1:], strict=False):
        wrapped = (
            line and following and len(line) >= 0.6 * longest and not _SENTENCE_END.search(line)
        )
        out += [" " if wrapped else "\n", following]
    return "".join(out)


def _trim_lines(text: str) -> str:
    return "\n".join(line.strip() for line in text.split("\n"))


def _docx_lines(container):
    """Paragraphs and table cells, in document order. A merged cell is read once."""
    for block in container.iter_inner_content():
        if isinstance(block, Table):
            # Not row.cells: its cost follows gridSpan and vMerge, which the file controls.
            for tr in block._tbl.tr_lst:
                for tc in tr.tc_lst:
                    if tc.vMerge != "continue":
                        yield from _docx_lines(_Cell(tc, block))
        else:
            yield block.text


def _check_docx_size(data: bytes) -> None:
    """Unzip in bounded chunks and count, to stop zip bombs before python-docx loads them."""
    total = xml_total = 0
    too_large = "That DOCX file is too large to read once unzipped."
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for info in archive.infolist():
            # Other codecs can't be decompressed in bounded chunks, and Word doesn't use them.
            if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                raise FileError("Couldn't read DOCX file. Is it corrupted?")
            info.file_size = MAX_DOCX_BYTES + 100_000  # the declared size is attacker-controlled
            is_xml = info.filename.lower().endswith((".xml", ".rels"))
            with archive.open(info) as member:
                chunk = member.read(65536)
                is_xml = is_xml or chunk.startswith(_XML_STARTS)
                while chunk:
                    total += len(chunk)
                    xml_total += len(chunk) if is_xml else 0
                    if total > MAX_DOCX_BYTES or xml_total > MAX_DOCX_XML_BYTES:
                        raise FileError(too_large)
                    chunk = member.read(65536)


def _decode(data: bytes) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace")
