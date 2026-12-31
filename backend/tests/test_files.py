# AI Content Detector - CSC3003S Capstone Project (2025)
# Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import io

import docx
import pytest

from app.files import extract_text, unwrap_lines


def saved(document):
    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


def test_docx_tables_are_read_in_document_order():
    document = docx.Document()
    document.add_paragraph("Before")
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).merge(table.cell(0, 1)).text = "Merged heading"
    table.cell(1, 0).text = "Left"
    table.cell(1, 1).add_table(rows=1, cols=1).cell(0, 0).text = "Nested"
    document.add_paragraph("After")
    text = extract_text("t.docx", saved(document), 1_000)
    assert [line for line in text.split("\n") if line] == [
        "Before",
        "Merged heading",
        "Left",
        "Nested",
        "After",
    ]


def test_docx_vertically_merged_cell_is_read_once():
    document = docx.Document()
    table = document.add_table(rows=2, cols=1)
    table.cell(0, 0).merge(table.cell(1, 0)).text = "Once"
    assert extract_text("t.docx", saved(document), 1_000) == "Once"


FULL = "this line of a wrapped paragraph runs all the way to the margin"  # 63 characters


def test_wrapped_lines_are_joined():
    assert unwrap_lines(f"{FULL}\n{FULL}\nand ends.") == f"{FULL} {FULL} and ends."


@pytest.mark.parametrize(
    "end", [".", "!", "?", ":", '."', ".'", ".)", "?]", ".\u201d", ":\u2019", "!}", ".\u00bb"]
)
def test_a_line_that_ends_a_sentence_is_kept(end):
    text = f"{FULL}{end}\n{FULL}"
    assert unwrap_lines(text) == text


def test_short_lines_blank_lines_and_headings_are_kept():
    for text in (
        f"A Short Heading\n{FULL}",
        f"{FULL}\n\n{FULL}",
        f"{FULL}\n",
        "",
        "\n\n",
    ):
        assert unwrap_lines(text) == text


def test_lines_are_trimmed_like_the_browser_does():
    assert unwrap_lines(f"  {FULL} \n and ends. ") == f"{FULL} and ends."
    assert unwrap_lines(f"{FULL}\n   \n{FULL}") == f"{FULL}\n\n{FULL}"


def test_the_sixty_percent_boundary():
    longest = "x" * 100
    assert unwrap_lines(f"{'y' * 60}\n{longest}") == f"{'y' * 60} {longest}"
    assert unwrap_lines(f"{'y' * 59}\n{longest}") == f"{'y' * 59}\n{longest}"


def test_txt_files_keep_their_line_breaks():
    assert extract_text("a.txt", f"{FULL}\n{FULL}".encode(), 1_000) == f"{FULL}\n{FULL}"
