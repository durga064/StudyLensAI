import chromadb
from backend.config import CHROMA_DIR


class VectorStore:
    def __init__(self):
        CHROMA_DIR.mkdir(parents=True, exist_ok=True)
        self.client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        self.collection = self.client.get_or_create_collection(
            name="studylens_documents",
            metadata={"hnsw:space": "cosine"},
        )

    def add_chunks(self, chunks: list[dict], embeddings: list[list[float]]):
        if not chunks:
            return
        self.collection.add(
            ids=[c["id"] for c in chunks],
            embeddings=embeddings,
            documents=[c["text"] for c in chunks],
            metadatas=[{
                "document_id": c["document_id"],
                "document_name": c["document_name"],
                "page_number": c["page_number"],
                "chunk_index": c["chunk_index"],
            } for c in chunks],
        )

    def search(self, query_embedding: list[float], document_ids: list[str], top_k: int = 6):
        if not document_ids:
            return []
        results = self.collection.query(
            query_embeddings=[query_embedding],
            n_results=max(top_k, 1),
            where={"document_id": {"$in": document_ids}},
            include=["documents", "metadatas", "distances"],
        )
        output = []
        for text, meta, distance in zip(
            results["documents"][0],
            results["metadatas"][0],
            results["distances"][0],
        ):
            output.append({
                "text": text,
                "document_id": meta["document_id"],
                "document_name": meta["document_name"],
                "page_number": meta["page_number"],
                "distance": distance,
            })
        return output

    def delete_document(self, document_id: str):
        self.collection.delete(where={"document_id": document_id})
