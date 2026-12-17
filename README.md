# StudyLens AI

StudyLens AI is a document-grounded research assistant for PDF study materials. It extracts PDF text, stores indexed chunks in ChromaDB, retrieves relevant evidence, and generates answers, summaries, and comparisons with source page references.

## Features

- PDF upload, validation, processing status, and document management
- Page-preserving text extraction and configurable chunking
- Sentence Transformers embeddings and persistent ChromaDB storage
- Document-grounded question answering with cited excerpts
- Research sessions and persistent conversation history
- Summaries and multi-document comparisons
- Responsive React interface

## Technology

- Frontend: React, Vite, Lucide icons
- Backend: Python, FastAPI
- PDF: PyMuPDF
- Embeddings: Sentence Transformers (`all-MiniLM-L6-v2`)
- Vector database: ChromaDB
- LLM: OpenAI Chat Completions
- Records: SQLite
- Tests: pytest and FastAPI TestClient

## Windows setup

```powershell
cd C:\Users\Lakshmi\OneDrive\Desktop\StudyLensAI
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
npm install
Copy-Item .env.example .env
```

Set `OPENAI_API_KEY` and optionally `OPENAI_MODEL` in `.env`. Upload and retrieval work without a key, but answer generation requires one.

## Run

Terminal 1:

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn backend.main:app --reload --port 8000
```

Terminal 2:

```powershell
npm run dev
```

Open `http://localhost:5173`. API documentation is at `http://localhost:8000/docs`.

## Tests

```powershell
.\.venv\Scripts\Activate.ps1
pytest -q
npm run build
```

## API

- `GET /health`
- `GET /api/info`
- `POST /api/documents/upload`
- `GET /api/documents`
- `GET /api/documents/{document_id}`
- `GET /api/documents/{document_id}/file`
- `DELETE /api/documents/{document_id}`
- `POST /api/research/ask`
- `POST /api/research/summarize`
- `POST /api/research/compare`
- `GET /api/research/sessions`
- `DELETE /api/research/sessions/{session_id}`

## Data and limitations

Generated databases and uploads are stored under `data/`; neither is intended for Git. Scanned PDFs are not OCR-processed. A missing OpenAI key produces a clear configuration error instead of a fabricated answer. Sentence Transformers is attempted first, with a deterministic local fallback embedding only if the model cannot load.
