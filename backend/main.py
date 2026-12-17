import json
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

import fitz
from fastapi import FastAPI, HTTPException, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from pydantic import BaseModel, Field

from backend.config import DATA_DIR, settings
from backend.database import init_db, connect
from backend.services.pdf_processor import extract_pdf_pages
from backend.services.chunker import chunk_pages
from backend.services.embeddings import EmbeddingService
from backend.services.rag_pipeline import answer_question, summarize, compare, vector_store


app = FastAPI(title="StudyLens AI", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = DATA_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
embedding_service = EmbeddingService()
init_db()


class AskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    document_ids: list[str] = Field(min_length=1)
    session_id: str | None = None


class SummarizeRequest(BaseModel):
    document_id: str
    summary_type: str = "Detailed Summary"


class CompareRequest(BaseModel):
    document_ids: list[str] = Field(min_length=2)


def now():
    return datetime.now(timezone.utc).isoformat()


@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, exc: Exception):
    return JSONResponse(status_code=500, content={"detail": "An unexpected server error occurred."})


@app.get("/health")
def health():
    return {"status": "ok", "service": "StudyLens AI"}


@app.get("/api/info")
def info():
    return {
        "name": "StudyLens AI",
        "llm_configured": bool(settings.openai_api_key),
        "model": settings.openai_model,
    }


@app.post("/api/documents/upload")
async def upload_document(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(400, "A PDF file is required.")
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Only PDF files are supported.")
    content = await file.read()
    if len(content) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"PDF exceeds the {settings.max_upload_mb} MB upload limit.")
    if not content:
        raise HTTPException(400, "The uploaded PDF is empty.")
    if not content.startswith(b"%PDF"):
        raise HTTPException(400, "The uploaded file is not a valid PDF.")

    document_id = str(uuid.uuid4())
    file_path = UPLOAD_DIR / f"{document_id}.pdf"
    file_path.write_bytes(content)

    with connect() as conn:
        conn.execute(
            "INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?, ?)",
            (document_id, file.filename, str(file_path), now(), "Processing", 0, None),
        )

    try:
        pages = extract_pdf_pages(str(file_path))
        page_count = len(pages)
        extractable = sum(1 for page in pages if page["text"].strip())
        if page_count == 0:
            raise ValueError("The PDF contains no pages.")
        if extractable == 0:
            raise ValueError("No extractable text was found. Scanned PDFs require OCR, which is not supported.")

        chunks = chunk_pages(pages, document_id, file.filename)
        embeddings = embedding_service.encode([chunk["text"] for chunk in chunks])
        vector_store.add_chunks(chunks, embeddings)
        with connect() as conn:
            conn.execute(
                "UPDATE documents SET processing_status='Completed', page_count=?, processing_error=NULL WHERE document_id=?",
                (page_count, document_id),
            )
    except Exception as exc:
        if isinstance(exc, (ValueError, fitz.FileDataError)):
            message = str(exc)
        else:
            message = "The PDF could not be processed."
        with connect() as conn:
            conn.execute(
                "UPDATE documents SET processing_status='Failed', processing_error=? WHERE document_id=?",
                (message, document_id),
            )
        try:
            file_path.unlink(missing_ok=True)
        except OSError:
            pass

    with connect() as conn:
        row = conn.execute("SELECT * FROM documents WHERE document_id=?", (document_id,)).fetchone()
    return dict(row)


@app.get("/api/documents")
def list_documents():
    with connect() as conn:
        rows = conn.execute("SELECT * FROM documents ORDER BY upload_date DESC").fetchall()
    return [dict(row) for row in rows]


@app.get("/api/documents/{document_id}")
def get_document(document_id: str):
    with connect() as conn:
        row = conn.execute("SELECT * FROM documents WHERE document_id=?", (document_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Document not found.")
    return dict(row)


@app.get("/api/documents/{document_id}/file")
def get_document_file(document_id: str):
    with connect() as conn:
        row = conn.execute("SELECT file_path, document_name FROM documents WHERE document_id=?", (document_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Document not found.")
    path = Path(row["file_path"])
    if not path.exists():
        raise HTTPException(404, "Document file is no longer available.")
    return FileResponse(path, media_type="application/pdf", filename=row["document_name"])


@app.get("/api/documents/{document_id}/status")
def document_status(document_id: str):
    return get_document(document_id)


@app.delete("/api/documents/{document_id}")
def delete_document(document_id: str):
    with connect() as conn:
        row = conn.execute("SELECT file_path FROM documents WHERE document_id=?", (document_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Document not found.")
        conn.execute("DELETE FROM session_documents WHERE document_id=?", (document_id,))
        conn.execute("DELETE FROM documents WHERE document_id=?", (document_id,))
    vector_store.delete_document(document_id)
    try:
        Path(row["file_path"]).unlink(missing_ok=True)
    except OSError:
        pass
    return {"deleted": True, "document_id": document_id}


def ensure_session(session_id: str | None, document_ids: list[str], title: str) -> str:
    if session_id:
        with connect() as conn:
            if conn.execute("SELECT 1 FROM research_sessions WHERE session_id=?", (session_id,)).fetchone():
                for document_id in document_ids:
                    conn.execute(
                        "INSERT OR IGNORE INTO session_documents VALUES (?, ?)",
                        (session_id, document_id),
                    )
                return session_id
    new_id = session_id or str(uuid.uuid4())
    with connect() as conn:
        conn.execute(
            "INSERT INTO research_sessions VALUES (?, ?, ?, ?)",
            (new_id, title[:80], now(), now()),
        )
        for document_id in document_ids:
            conn.execute("INSERT OR IGNORE INTO session_documents VALUES (?, ?)", (new_id, document_id))
    return new_id


@app.post("/api/research/ask")
@app.post("/api/chat")
def ask(payload: AskRequest):
    with connect() as conn:
        valid = conn.execute(
            f"SELECT document_id FROM documents WHERE processing_status='Completed' AND document_id IN ({','.join('?' for _ in payload.document_ids)})",
            payload.document_ids,
        ).fetchall()
    valid_ids = [row["document_id"] for row in valid]
    if not valid_ids:
        raise HTTPException(400, "Select at least one successfully processed document.")

    session_id = ensure_session(payload.session_id, valid_ids, payload.question)
    with connect() as conn:
        history = conn.execute(
            "SELECT role, content FROM messages WHERE session_id=? ORDER BY created_at DESC LIMIT 6",
            (session_id,),
        ).fetchall()
    history = [dict(row) for row in reversed(history)]

    try:
        result = answer_question(payload.question, valid_ids, history)
    except RuntimeError as exc:
        raise HTTPException(503, str(exc))

    message_id = str(uuid.uuid4())
    answer_id = str(uuid.uuid4())
    timestamp = now()
    with connect() as conn:
        conn.execute(
            "INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?)",
            (message_id, session_id, "user", payload.question, None, timestamp),
        )
        conn.execute(
            "INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?)",
            (answer_id, session_id, "assistant", result["answer"], json.dumps(result["sources"]), timestamp),
        )
        conn.execute("UPDATE research_sessions SET updated_at=? WHERE session_id=?", (timestamp, session_id))
    return {"session_id": session_id, "answer": result["answer"], "sources": result["sources"]}


@app.post("/api/research/summarize")
def summarize_document(payload: SummarizeRequest):
    with connect() as conn:
        row = conn.execute("SELECT * FROM documents WHERE document_id=?", (payload.document_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Document not found.")
    if row["processing_status"] != "Completed":
        raise HTTPException(400, "The document has not finished processing.")
    try:
        return summarize(row["document_name"], payload.document_id, payload.summary_type)
    except RuntimeError as exc:
        raise HTTPException(503, str(exc))


@app.post("/api/research/compare")
def compare_documents(payload: CompareRequest):
    try:
        return compare(payload.document_ids)
    except RuntimeError as exc:
        raise HTTPException(503, str(exc))


@app.get("/api/research/sessions")
def list_sessions():
    with connect() as conn:
        sessions = conn.execute("SELECT * FROM research_sessions ORDER BY updated_at DESC").fetchall()
        result = []
        for session in sessions:
            sid = session["session_id"]
            docs = conn.execute(
                "SELECT d.document_id, d.document_name FROM session_documents sd JOIN documents d ON d.document_id=sd.document_id WHERE sd.session_id=?",
                (sid,),
            ).fetchall()
            messages = conn.execute(
                "SELECT message_id, role, content, sources, created_at FROM messages WHERE session_id=? ORDER BY created_at",
                (sid,),
            ).fetchall()
            item = dict(session)
            item["documents"] = [dict(doc) for doc in docs]
            item["messages"] = [
                {**dict(message), "sources": json.loads(message["sources"]) if message["sources"] else []}
                for message in messages
            ]
            result.append(item)
    return result


@app.get("/api/research/sessions/{session_id}")
def get_session(session_id: str):
    sessions = list_sessions()
    for session in sessions:
        if session["session_id"] == session_id:
            return session
    raise HTTPException(404, "Research session not found.")


@app.delete("/api/research/sessions/{session_id}")
def delete_session(session_id: str):
    with connect() as conn:
        result = conn.execute("DELETE FROM research_sessions WHERE session_id=?", (session_id,))
    if result.rowcount == 0:
        raise HTTPException(404, "Research session not found.")
    return {"deleted": True, "session_id": session_id}
