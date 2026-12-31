# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import asyncio
import io
import zipfile

import docx
import pytest
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app import files
from app.limits import BodyLimit


def upload(client, name, data):
    return client.post("/api/detect/file", files={"file": (name, data)})


def make_docx(*paragraphs):
    document = docx.Document()
    for paragraph in paragraphs:
        document.add_paragraph(paragraph)
    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


def test_rejects_text_over_the_schema_limit(client):
    res = client.post("/api/detect", json={"text": "a" * 200_001})
    assert res.status_code == 422


def test_rejects_oversized_body(client, settings):
    res = client.post(
        "/api/detect",
        content=b"x" * (settings.max_file_bytes + 500_001),
        headers={"Content-Type": "application/json", "Origin": "http://localhost:5173"},
    )
    assert res.status_code == 413
    assert res.json()["detail"] == "Request is too large."
    assert res.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_body_limit_counts_streamed_chunks():
    """No Content-Length: the bytes are counted as they arrive, and reading stops."""
    received, sent = [], []

    async def receive():
        received.append(1)
        return {"type": "http.request", "body": b"x" * 40, "more_body": True}

    async def send(message):
        sent.append(message)

    async def app(scope, receive, send):
        raise AssertionError("an oversized body must not reach the app")

    asyncio.run(BodyLimit(app, max_bytes=100)({"type": "http"}, receive, send))
    assert sent[0]["status"] == 413
    assert len(received) == 3


def test_body_limit_replays_chunks_in_order():
    chunks = [
        {"type": "http.request", "body": b"ab", "more_body": True},
        {"type": "http.request", "body": b"cd", "more_body": False},
    ]
    seen = []

    async def receive():
        return chunks.pop(0)

    async def app(scope, receive, send):
        seen.append(await receive())

    asyncio.run(BodyLimit(app, max_bytes=4)({"type": "http"}, receive, None))
    assert seen == [{"type": "http.request", "body": b"abcd", "more_body": False}]


def test_rejects_docx_that_unzips_too_large(client, monkeypatch):
    monkeypatch.setattr(files, "MAX_DOCX_BYTES", 100_000)
    res = upload(client, "bomb.docx", make_docx("a " * 100_000))
    assert res.status_code == 400
    assert "too large" in res.json()["detail"]


def test_docx_size_check_ignores_lying_headers(monkeypatch):
    monkeypatch.setattr(files, "MAX_DOCX_BYTES", 100_000)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("word/document.xml", b"a" * 200_000)
    data = bytearray(buf.getvalue())
    # Claim 10 uncompressed bytes in both the local and central headers.
    for signature, offset in ((b"PK\x03\x04", 22), (b"PK\x01\x02", 24)):
        at = data.index(signature) + offset
        data[at : at + 4] = (10).to_bytes(4, "little")
    with pytest.raises(files.FileError, match="too large"):
        files.extract_text("lie.docx", bytes(data), 50_000)


def test_rejects_docx_with_unusual_compression():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_BZIP2) as archive:
        archive.writestr("word/document.xml", b"a" * 200_000)
    with pytest.raises(files.FileError):
        files.extract_text("odd.docx", buf.getvalue(), 50_000)


class FakePage:
    def __init__(self, text, read):
        self.text, self.read = text, read

    def get_contents(self):
        return None

    def extract_text(self, **visitors):
        self.read.append(1)
        return self.text


def fake_reader(monkeypatch, page_text, pages):
    read = []

    class Reader:
        def __init__(self, stream):
            self.pages = [FakePage(page_text, read) for _ in range(pages)]

    monkeypatch.setattr(files, "PdfReader", Reader)
    return read


def test_pdf_extraction_stops_once_too_long(client, settings, monkeypatch):
    read = fake_reader(monkeypatch, "word " * 2_000, pages=100)
    res = upload(client, "long.pdf", b"%PDF")
    assert res.status_code == 400
    assert res.json()["detail"] == f"Text must be under {settings.max_chars:,} characters."
    assert len(read) < 10


def test_pdf_invisible_characters_do_not_cut_a_document_short(monkeypatch):
    """Stripped characters must not count, or a truncated document would be scored."""
    read = fake_reader(monkeypatch, "word\u200b\u200b\u200b\u200b\u200b\u200b " * 100, pages=5)
    files.extract_text("sneaky.pdf", b"%PDF", 3_000)
    assert len(read) == 5


def test_pdf_line_padding_does_not_cut_a_document_short(monkeypatch):
    """Unwrapping trims lines, so the padding must not count towards the early stop."""
    read = fake_reader(monkeypatch, "word      \n" * 100, pages=5)
    files.extract_text("padded.pdf", b"%PDF", 3_000)
    assert len(read) == 5


def test_empty_pdf(monkeypatch):
    fake_reader(monkeypatch, None, pages=2)
    assert files.extract_text("blank.pdf", b"%PDF", 100) == ""


def stream(data, **entries):
    obj = DecodedStreamObject()
    obj.set_data(data)
    obj.update({NameObject(f"/{key}"): value for key, value in entries.items()})
    return obj


def make_pdf(pages=1, content=None, form=None):
    """A real PDF: every page runs `content`, which may draw `form` as /F."""
    writer = PdfWriter()
    for _ in range(pages):
        page = writer.add_blank_page(100, 100)
        if content is not None:
            page[NameObject("/Contents")] = writer._add_object(stream(content))
        if form is not None:
            resources = DictionaryObject({NameObject("/Font"): DictionaryObject()})
            xform = stream(form, Subtype=NameObject("/Form"), Resources=resources)
            forms = DictionaryObject({NameObject("/F"): writer._add_object(xform)})
            page[NameObject("/Resources")] = DictionaryObject({NameObject("/XObject"): forms})
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def test_rejects_a_pdf_with_too_many_pages():
    files.extract_text("ok.pdf", make_pdf(pages=200), 1_000)
    with pytest.raises(files.FileError, match="too long"):
        files.extract_text("many.pdf", make_pdf(pages=201), 1_000)


def test_rejects_a_pdf_with_too_much_page_content(monkeypatch):
    """Counted across pages. pypdf's ContentStream is falsy, so this also covers that trap."""
    monkeypatch.setattr(files, "MAX_PDF_CONTENT_BYTES", 1_000)
    files.extract_text("ok.pdf", make_pdf(content=b"0 0 m " * 100), 1_000)
    with pytest.raises(files.FileError, match="too complex"):
        files.extract_text("big.pdf", make_pdf(pages=2, content=b"0 0 m " * 100), 1_000)


@pytest.mark.parametrize("content", [b"/F Do", b"/F Do 0 0 m"])
def test_pdf_time_budget_reaches_into_form_xobjects(monkeypatch, caplog, content):
    """pypdf swallows errors raised inside a form, so the next check out has to raise again."""
    clock = iter([0.0, 0.0])  # the start, then the check before Do; after that time is up
    monkeypatch.setattr(files.time, "monotonic", lambda: next(clock, 100.0))
    data = make_pdf(content=content, form=b"BT (x) Tj ET")
    with pytest.raises(files.FileError, match="too complex"):
        files.extract_text("forms.pdf", data, 1_000)
    assert "Impossible to decode XFormObject" in caplog.text  # it was raised inside the form


def add_part(data, name, content):
    buf = io.BytesIO(data)
    with zipfile.ZipFile(buf, "a", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(name, content)
    return buf.getvalue()


@pytest.mark.parametrize(
    ("name", "start"),
    [
        ("word/extra.xml", b"<a>"),
        ("word/_rels/extra.rels", b"<a>"),
        ("word/EXTRA.XML", b"<a>"),
        # python-docx parses by declared content type, so a renamed part is XML all the same.
        ("word/disguised.png", b"<a>"),
        ("word/disguised.bin", b"\xef\xbb\xbf<a>"),
        ("word/utf16.dat", "<a>".encode("utf-16")),
    ],
)
def test_docx_xml_parts_have_a_smaller_cap(name, start):
    data = add_part(make_docx("hello"), name, start + b"x" * 5_000_000)
    with pytest.raises(files.FileError, match="too large"):
        files.extract_text("xml.docx", data, 50_000)


def test_docx_images_only_count_towards_the_archive_cap():
    data = add_part(make_docx("hello"), "word/media/big.png", b"\x89PNG\r\n" + bytes(6_000_000))
    assert files.extract_text("photo.docx", data, 50_000) == "hello"
