import fitz
from backend.services.text_cleaner import clean_text
from backend.services.chunker import chunk_pages
from backend.services.pdf_processor import extract_pdf_pages


def test_clean_text():
    assert clean_text("  Hello\tworld \n\n\n next ") == "Hello world \n\n next"


def test_chunk_metadata():
    chunks = chunk_pages([{"page_number": 2, "text": "A" * 1100}], "doc-1", "Test.pdf", 1000, 200)
    assert len(chunks) == 2
    assert chunks[0]["document_id"] == "doc-1"
    assert chunks[0]["document_name"] == "Test.pdf"
    assert chunks[0]["page_number"] == 2
    assert chunks[0]["id"] == "doc-1-chunk-0"


def test_pdf_extraction(tmp_path):
    path = tmp_path / "sample.pdf"
    pdf = fitz.open()
    page = pdf.new_page()
    page.insert_text((72, 72), "A document about machine learning.")
    pdf.save(path)
    pdf.close()
    pages = extract_pdf_pages(str(path))
    assert len(pages) == 1
    assert "machine learning" in pages[0]["text"]
