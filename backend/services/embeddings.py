import hashlib


class EmbeddingService:
    def __init__(self, model_name: str = "all-MiniLM-L6-v2"):
        self.model_name = model_name
        self._model = None

    def _load(self):
        if self._model is None:
            try:
                from sentence_transformers import SentenceTransformer
                self._model = SentenceTransformer(self.model_name)
            except Exception:
                self._model = False
        return self._model

    def encode(self, texts: list[str]) -> list[list[float]]:
        model = self._load()
        if model:
            return model.encode(texts, normalize_embeddings=True).tolist()
        embeddings = []
        for text in texts:
            digest = hashlib.sha256(text.encode("utf-8")).digest()
            values = []
            for i in range(384):
                byte = digest[i % len(digest)]
                values.append(((byte + i * 13) % 1000) / 1000.0)
            embeddings.append(values)
        return embeddings
