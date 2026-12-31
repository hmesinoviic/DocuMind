# DocuMind AI

**Document intelligence workspace** — a full-stack portfolio project that combines a C# application backend, a Python AI microservice, vector search and a Next.js interface.

Upload documents, retrieve relevant passages, ask questions with source citations, and manage a private knowledge base. Start without an API key using offline retrieval; optionally enable neural embeddings and an LLM for generative answers.

## Preview

![DocuMind dashboard with a sample indexed document](docs/screenshots/dashboard.png)

[AI answer with sources](docs/screenshots/answer.png) · [Mobile dashboard](docs/screenshots/mobile.png)

## Capabilities

- JWT authentication, registration, isolated demo accounts and Member/Admin roles.
- Private document library: PDF, DOCX, UTF-8 TXT and Markdown, up to 10 MB per file; download and delete originals.
- PDF page-aware extraction, overlapping chunks, document indexing and PostgreSQL / pgvector cosine similarity.
- Local feature-hash vectors and extractive answers **without paid credentials**.
- Optional provider-backed semantic embeddings and generative answers, with ranked source cards.
- Document-scoped retrieval, conversation history and removal of stored source references when a document is deleted.
- Responsive dashboard, upload drop zone, document filtering and sample handbook.
- Swagger API documentation, Docker Compose, automated checks and a tenant-isolation smoke test.

## Get started (Windows, macOS or Linux)

Install **Docker Desktop** (or Docker Engine with Docker Compose). On Windows, open Docker Desktop first and ensure it is running Linux containers.

Open this directory in VS Code or a terminal.

PowerShell:

```powershell
Copy-Item .env.example .env
notepad .env
docker compose up -d --build
```

Bash:

```bash
cp .env.example .env
# Edit .env: replace the database password and JWT secret.
docker compose up -d --build
```

Set `POSTGRES_PASSWORD` to a strong password without semicolons, and `JWT_SECRET` to a unique random value of at least 32 bytes (e.g., 64 hex characters). Keep the .env file private; never push it to GitHub.

| Service | Local address |
|---|---|
| Web workspace | http://localhost:3000 |
| Swagger API | http://localhost:8080/swagger |
| Health endpoint | http://localhost:8080/api/health |

The first build downloads container images and dependencies. Wait until the services are ready (`docker compose ps`). If necessary, inspect `docker compose logs -f api ai web`.

Open the web app, create an account or choose **Try an isolated demo**, then choose **Load sample document** on the dashboard. Ask: **How many vacation days are provided?**. The example handbook is fictional and the answer is in the document (25 days).

```bash
docker compose down          # stop; data persists in the named volume
docker compose up -d        # start again
# docker compose down -v     # destructive: deletes all documents, accounts, history
```

## AI modes and privacy

By default, DocuMind uses deterministic normalized lexical feature hashing (384 dimensions) and returns evidence excerpts with citations. This is actual local vector retrieval, not an LLM or true neural semantic understanding.

To enable LLM-generated answers, edit `.env`:

```dotenv
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4o-mini
```

For neural semantic retrieval, additionally set:

```dotenv
EMBEDDING_PROVIDER=openai
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
```

Then run `docker compose up -d --force-recreate ai`. Existing documents indexed with a different embedding provider are excluded from retrieval. Download and re-upload them using the same provider, or start a new development database. **Changing only the LLM mode does not require re-indexing.**

With a generative provider, the question and retrieved excerpts are sent to the configured external API. With external embeddings enabled, document chunks and queries are also sent to the provider. Costs and availability depend on the provider. Only use documents you are permitted to process. Local mode does not call the provider when no key is set. If generative answering fails, the app falls back to excerpts and labels the result accordingly.

Scanned image-only PDFs are rejected rather than silently indexed; OCR is a future enhancement.

## Architecture

```mermaid
flowchart LR
    U[Browser] --> W[Next.js UI and API proxy]
    W --> A[ASP.NET Core 10 API]
    A -->|EF Core / SQL| P[(PostgreSQL + pgvector)]
    A -->|HTTP| S[Python FastAPI]
    S -. optional .-> L[Embedding / LLM provider]
```

The .NET API is the sole owner of app data, auth and authorization. Python extracts text and creates vectors; the backend ranks vectors directly in PostgreSQL with ownership and model-space filters. Only relevant chunks are passed to the answer endpoint. Raw files and chunk text are stored separately in PostgreSQL. Next.js forwards only selected headers to the configured API.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for design decisions, data model, boundaries and API routes.

## Development and testing

Python service:

```bash
cd ai
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m unittest discover -s tests -v
uvicorn main:app --reload --port 8000
```

Backend: open `DocuMind.sln` in Visual Studio or use the .NET 10 SDK. PostgreSQL 17 with pgvector, and the Python service are required. Use environment variables or .NET user secrets for the database connection and JWT key.

```bash
dotnet build backend/DocuMind.Api/DocuMind.Api.csproj
dotnet run --project backend/DocuMind.Api --urls http://localhost:8080
```

Required environment variables for manual backend startup: `ConnectionStrings__Default` (Npgsql connection string), `Jwt__Secret` (32+ bytes), and optional `Ai__BaseUrl` (defaults to port 8000).

Frontend: Node.js 22+.

```bash
cd web
npm ci
npm run dev
npm run build
npm run typecheck
```

The Next.js server defaults to forwarding requests to http://127.0.0.1:8080. Override its `API_URL` environment variable if needed. Do not expose the AI worker directly to the public internet.

Run the full-stack smoke check after starting Compose:

```bash
python tests/smoke.py
```

Swagger is available locally. Register or log in and copy the token into Swagger's Authorize dialog. The workflow in `.github/workflows/ci.yml` checks the backend build, frontend build/typecheck, Python tests, and the Docker smoke test.

See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the verified local results and remaining limitations.

## Production readiness and roadmap

This is an advanced **portfolio MVP**, not a hardened enterprise SaaS. Before a public deployment, replace the development bootstrap with reviewed EF migrations; use TLS and managed secrets; implement password reset, verified email, refresh-token rotation or secure cookie sessions, tenant and global quotas, demo cleanup, stronger abuse controls and monitoring. The session token resides in browser sessionStorage and expires after eight hours. Document parsing is synchronous and CPU-bound; production should use a background queue and sandbox untrusted uploads. Configure backups and data retention. Embeddings and generated responses can be wrong; verify original sources. The app uses exact vector ranking; benchmark and migrate to an appropriate pgvector index as the corpus grows. Do not expose Swagger publicly without a deliberate security policy.

Suggested next steps: OCR, team workspaces, document versioning, background ingest, streaming answers, evaluation datasets, local neural embedding models, Azure/AWS deployment.

## GitHub

Create an empty repository named `documind-ai`, then from this folder:

```bash
git init -b main
git add .
git commit -m "Build DocuMind AI document intelligence platform"
git remote add origin https://github.com/YOUR_USERNAME/documind-ai.git
git push -u origin main
```

Never commit API keys, real documents, passwords or local database exports.

**Stack:** C# · ASP.NET Core · Entity Framework Core · Python · FastAPI · PostgreSQL · pgvector · Next.js · React · TypeScript · Docker · GitHub Actions.
