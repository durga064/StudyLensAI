
def chunk_pages(pages: list[dict], document_id: str, document_name: str,
                chunk_size: int = 1000, overlap: int = 200) -> list[dict]:
    chunks = []
    chunk_index = 0
    for page in pages:
        text = page["text"]
        if not text:
            continue
        start = 0
        while start < len(text):
            end = min(start + chunk_size, len(text))
            piece = text[start:end].strip()
            if piece:
                chunks.append({
                    "id": f"{document_id}-chunk-{chunk_index}",
                    "text": piece,
                    "document_id": document_id,
                    "document_name": document_name,
                    "page_number": page["page_number"],
                    "chunk_index": chunk_index,
                })
                chunk_index += 1
            if end == len(text):
                break
            start = max(end - overlap, start + 1)
    return chunks
