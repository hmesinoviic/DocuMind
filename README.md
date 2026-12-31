# DocuMind AI

[![Try DocuMind AI](https://img.shields.io/badge/Try_DocuMind_AI-Live_demo-6149e6?style=for-the-badge)](https://documind.hmesinovic.dev/)

Choose **Try the demo**, load the sample handbook and ask how many vacation days employees receive. The first request may take a minute while the API starts.

[![DocuMind CI](https://github.com/hmesinoviic/DocuMind/actions/workflows/ci.yml/badge.svg)](https://github.com/hmesinoviic/DocuMind/actions/workflows/ci.yml)
![.NET 10](https://img.shields.io/badge/.NET-10-512BD4)
![FastAPI](https://img.shields.io/badge/Python-FastAPI-00796B)
![Next.js](https://img.shields.io/badge/Next.js-TypeScript-111827)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-336791)

Upload a document, ask a question and check the passages behind the answer. DocuMind runs locally with Docker Compose. You can search and read excerpts without an API key or connect a language model to generate answers with citations.

**[Quick start](#quick-start) · [Architecture](#architecture) · [AI options](#ai-modes-and-privacy) · [Testing](#development-and-testing)**

## Version 4.1

[Pricing](https://documind.hmesinovic.dev/pricing) · [FAQ](https://documind.hmesinovic.dev/faq) · [Contact](https://documind.hmesinovic.dev/contact)

The public homepage has an interactive citation example. The demo uses a separate, temporary workspace. Sign in at /login or create an account at /register. For the release checklist, see [V4.1](docs/V41.md).

![DocuMind homepage with a sample alpine field guide](docs/screenshots/launch41.png)

## Version 4.0

[Features, rollout and limitations](docs/V4.md) · [Administration](/docs/V4.md#administration)

![Workspace](docs/screenshots/v4.png)

## Version 2

[Setup and deployment](docs/V2.md) · Google sign-in, email codes, streaming answers, optional automatic summaries, document comparison, quizzes, OCR, language estimates, light/dark mode, print-to-PDF and admin metrics.

## Preview

![DocuMind dashboard with a sample indexed document](docs/screenshots/dashboard.png)

[AI answer with sources](docs/screenshots/answer.png) · [Mobile dashboard](docs/screenshots/mobile.png)

## Capabilities

- JWT authentication, registration, isolated demo accounts and Member/Admin roles.
- Private document library: PDF, DOCX, XLSX, PPTX, JPG, PNG, UTF-8 TXT and Markdown, up to 4, 25 or 50 MB by plan. Download and delete originals.
- PDF page-aware extraction, overlapping chunks, document indexing and PostgreSQL / pgvector cosine similarity.
- Local feature-hash vectors and extractive answers **without paid credentials**.
- Optional provider-backed semantic embeddings and generative answers, with ranked source cards.
- Document-scoped retrieval, conversation history and removal of stored source references when a document is deleted.
- Responsive dashboard, upload drop zone, document filtering and sample handbook.
- Swagger API documentation, Docker Compose, automated checks and a tenant-isolation smoke test.

## Quick start

Install **Docker Desktop** (or Docker Engine with Docker Compose). On Windows, open Docker Desktop first and ensure it is running Linux containers.

Clone the repository and enter the project folder.

```bash
git clone https://github.com/hmesinoviic/DocuMind.git
cd DocuMind
```

Create a local configuration file. Save your changes before starting the containers.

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

Set `POSTGRES_PASSWORD` to a strong password without semicolons, and `JWT_SECRET` to a unique random value of at least 32 bytes (e.g., 64 hex characters). Keep the .env file private. Never push it to GitHub.

| Service | Local address |
|---|---|
| Web workspace | http://localhost:3000 |
| Swagger API | http://localhost:8080/swagger |
| Health endpoint | http://localhost:8080/api/health |

The first build downloads container images and dependencies. Wait until the services are ready (`docker compose ps`). If necessary, inspect `docker compose logs -f api ai web`.

Open the web app, create an account or choose **Try an isolated demo**, then choose **Load sample document** on the dashboard. Ask: **How many vacation days are provided?**. The example handbook is fictional and the answer is in the document (25 days).

```bash
docker compose down          # stop. Data persists in the named volume
docker compose up -d        # start again
# docker compose down -v     # destructive: deletes all documents, accounts, history
```

## AI modes and privacy

By default, DocuMind uses deterministic normalized lexical feature hashing (384 dimensions) and returns evidence excerpts with citations. This is actual local vector retrieval, not an LLM or true neural semantic understanding.

### Groq with local retrieval

Set the following variables in `.env`. Keep the variable names as shown. The Python service sends requests to the configured OpenAI-compatible endpoint.

```dotenv
OPENAI_API_KEY=your_groq_key_here
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_MODEL=openai/gpt-oss-120b
EMBEDDING_PROVIDER=local
```

Run `docker compose up -d --force-recreate ai` and ask a new question. **AI answer** indicates a generated response. **Evidence excerpts** indicates local excerpts. The question and selected passages leave your machine when generation is enabled. Use the fictional handbook for testing.

### OpenAI

For OpenAI generation, use these settings instead.

```dotenv
OPENAI_API_KEY=your_key_here
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
```

For neural semantic retrieval, additionally set:

```dotenv
EMBEDDING_PROVIDER=openai
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
```

Then run `docker compose up -d --force-recreate ai`. Existing documents indexed with a different embedding provider are excluded from retrieval. Download and re-upload them using the same provider, or start a new development database. **Changing only the LLM mode does not require re-indexing.**

With a generative provider, the question and retrieved excerpts are sent to the configured external API. With external embeddings enabled, document chunks and queries are also sent to the provider. Costs and availability depend on the provider. Only use documents you are permitted to process. Local mode does not call the provider when no key is set. If generative answering fails, the app falls back to excerpts and labels the result accordingly.

OCR runs on JPEG and PNG files and up to five PDF pages without extractable text per upload. Check extracted text against the original.

## Architecture

```mermaid
flowchart TD
    U[Browser] --> W[Next.js UI and API proxy]
    W --> A[ASP.NET Core 10 API]
    A -->|EF Core / SQL| P[(PostgreSQL + pgvector)]
    A -->|HTTP| S[Python FastAPI]
    S -. Optional .-> L[Embedding / LLM provider]
```

The .NET API is the sole owner of app data, auth and authorization. Python extracts text and creates vectors. The backend ranks vectors directly in PostgreSQL with ownership and model-space filters. Only relevant chunks are passed to the answer endpoint. Raw files and chunk text are stored separately in PostgreSQL. Next.js forwards only selected headers to the configured API.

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

This project is designed for local development and portfolio demonstrations. Before a public deployment, replace the development bootstrap with reviewed EF migrations. Use TLS and managed secrets. Implement password reset, refresh-token rotation or secure cookie sessions, tenant and global quotas, demo cleanup, stronger abuse controls and monitoring. The session token resides in browser sessionStorage and expires after eight hours. Document parsing is synchronous and CPU-bound. Production should use a background queue and sandbox untrusted uploads. Configure backups and data retention. Embeddings and generated responses can be wrong. Verify original sources. The app uses exact vector ranking. Benchmark and migrate to an appropriate pgvector index as the corpus grows. Do not expose Swagger publicly without a deliberate security policy.

Suggested next steps: team workspaces, document versioning, background ingest, evaluation datasets, local neural embedding models, Azure/AWS deployment.

---

Built by [Hasan Mesinovic](https://hmesinovic.dev) · [GitHub](https://github.com/hmesinoviic)
