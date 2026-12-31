# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import io
import multiprocessing
import sys
import threading
import time
import zipfile
from pathlib import Path

import docx
import pytest
from pypdf import PdfWriter
from pypdf.generic import ArrayObject, DictionaryObject, NameObject

from app import isolate
from app.files import FileError
from tests.test_limits import stream

FIXTURES = Path(__file__).parent / "TestFiles"


def upload(client, name, data):
    return client.post("/api/detect/file", files={"file": (name, data)})


def docx_with_body(body):
    buf = io.BytesIO()
    docx.Document().save(buf)
    out = io.BytesIO()
    namespace = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    xml = f'<w:document xmlns:w="{namespace}"><w:body>{body}</w:body></w:document>'
    with zipfile.ZipFile(buf) as source, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as target:
        for info in source.infolist():
            document = info.filename == "word/document.xml"
            target.writestr(info.filename, xml if document else source.read(info))
    return out.getvalue()


def pdf_with_shared_cmap(fonts):
    """Each font parses the same CMap again: seconds and memory outside the page content caps."""
    writer = PdfWriter()
    lines = b"".join(b"<%04x> <0041>\n" % i for i in range(100))
    cmap = writer._add_object(
        stream(
            b"begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange\n"
            + (b"100 beginbfchar\n" + lines + b"endbfchar\n") * 600
            + b"endcmap"
        ).flate_encode()
    )
    font = {
        NameObject("/Type"): NameObject("/Font"),
        NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
        NameObject("/ToUnicode"): cmap,
    }
    page = writer.add_blank_page(100, 100)
    page[NameObject("/Contents")] = writer._add_object(stream(b"BT /F0 1 Tf (a) Tj ET"))
    page[NameObject("/Resources")] = DictionaryObject(
        {
            NameObject("/Font"): DictionaryObject(
                {
                    NameObject(f"/F{i}"): writer._add_object(DictionaryObject(font))
                    for i in range(fonts)
                }
            ),
            NameObject("/ProcSet"): ArrayObject(),
        }
    )
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


@pytest.mark.parametrize(
    ("name", "build"),
    [
        ("fonts.pdf", lambda: pdf_with_shared_cmap(150)),
        ("tables.docx", lambda: docx_with_body("<w:p/><w:tbl/>" * 200_000)),
        (
            "runs.docx",
            lambda: docx_with_body("<w:p>" + "<w:r/><w:hyperlink/>" * 120_000 + "</w:p>"),
        ),
    ],
    ids=["shared-cmap", "paragraph-table", "run-hyperlink"],
)
def test_runaway_parsing_is_killed(client, monkeypatch, name, build):
    data = build()
    monkeypatch.setattr(isolate, "EXTRACT_SECONDS", 2.0)
    started = time.monotonic()
    res = upload(client, name, data)
    assert res.status_code == 400
    assert "too complex" in res.json()["detail"]
    assert time.monotonic() - started < 8
    assert multiprocessing.active_children() == []


@pytest.mark.parametrize("name", ["BatchTest.pdf", "BatchTest.docx"])
def test_real_files_still_extract(name):
    assert len(isolate.extract_isolated(name, (FIXTURES / name).read_bytes(), 50_000)) > 50


def test_errors_cross_the_process_boundary():
    with pytest.raises(FileError, match="Couldn't read PDF"):
        isolate.extract_isolated("bad.pdf", b"not a pdf", 50_000)


def test_a_child_that_dies_is_a_file_error():
    assert isolate._run(sys.exit, ())[0] is False


def test_busy_when_every_slot_is_taken(client, monkeypatch):
    monkeypatch.setattr(isolate, "QUEUE_SECONDS", 0.01)
    monkeypatch.setattr(isolate, "_slots", threading.BoundedSemaphore(1))
    isolate._slots.acquire()
    res = upload(client, "essay.pdf", b"%PDF")
    assert res.status_code == 503
    # Text files are not parsed in a child, so they never wait for a slot.
    assert isolate.extract_isolated("a.txt", b"hello", 10) == "hello"


def test_the_slot_is_released_after_a_failure(monkeypatch):
    monkeypatch.setattr(isolate, "_slots", threading.BoundedSemaphore(1))
    monkeypatch.setattr(isolate, "QUEUE_SECONDS", 0.01)
    for _ in range(2):
        with pytest.raises(FileError):
            isolate.extract_isolated("bad.pdf", b"not a pdf", 50_000)


def _allocate(sender):
    isolate._limit_memory()
    try:
        bytearray(2 * isolate.MEMORY_HEADROOM)
        sender.send((True, "allocated"))
    except MemoryError:
        sender.send((False, "refused"))


@pytest.mark.skipif(sys.platform != "linux", reason="only Linux enforces the memory limit")
def test_child_memory_is_capped():
    assert isolate._run(_allocate, ()) == (False, "refused")
