from openai import OpenAI
from backend.config import settings
from backend.services.embeddings import EmbeddingService
from backend.services.vector_store import VectorStore
from backend.services.prompt_builder import build_question_prompt, build_summary_prompt, build_comparison_prompt


embedding_service = EmbeddingService()
vector_store = VectorStore()


def retrieve(question: str, document_ids: list[str], top_k: int = 6) -> list[dict]:
    query_vector = embedding_service.encode([question])[0]
    sources = vector_store.search(query_vector, document_ids, top_k)
    return [source for source in sources if source["distance"] < 0.82]


def generate(prompt: str) -> str:
    if not settings.openai_api_key:
        raise RuntimeError("OPENAI_API_KEY is not configured")
    client = OpenAI(api_key=settings.openai_api_key, timeout=30)
    response = client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {"role": "system", "content": "You are an accurate document-grounded research assistant."},
            {"role": "user", "content": prompt},
        ],
        temperature=0.2,
    )
    return response.choices[0].message.content.strip()


def answer_question(question: str, document_ids: list[str], history: list[dict] | None = None) -> dict:
    sources = retrieve(question, document_ids)
    if not sources:
        return {
            "answer": "I could not find sufficient evidence in the selected document(s).",
            "sources": [],
        }
    answer = generate(build_question_prompt(question, sources, history))
    return {"answer": answer, "sources": sources}


def summarize(document_name: str, document_id: str, summary_type: str) -> dict:
    sources = retrieve("main findings, key topics, important points, conclusions", [document_id], top_k=10)
    if not sources:
        return {"answer": "I could not find sufficient evidence in this document.", "sources": []}
    answer = generate(build_summary_prompt(document_name, summary_type, sources))
    return {"answer": answer, "sources": sources}


def compare(document_ids: list[str]) -> dict:
    sources = []
    for document_id in document_ids:
        sources.extend(retrieve("main topics findings similarities differences dates figures", [document_id], top_k=5))
    if not sources:
        return {"answer": "I could not find sufficient evidence across the selected documents.", "sources": []}
    answer = generate(build_comparison_prompt(document_ids, sources))
    return {"answer": answer, "sources": sources}
