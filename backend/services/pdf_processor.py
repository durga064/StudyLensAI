import fitz
from backend.services.text_cleaner import clean_text


def extract_pdf_pages(file_path: str) -> list[dict]:
    pages = []
    with fitz.open(file_path) as pdf:
        for index, page in enumerate(pdf, start=1):
            text = clean_text(page.get_text("text"))
            pages.append({"page_number": index, "text": text})
    return pages
