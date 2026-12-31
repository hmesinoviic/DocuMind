# Engineering notes

## Responsibilities

| Layer | Responsibility |
|---|---|
| Next.js | User interface, session, same-origin API proxy |
| .NET Web API | Validation, JWT, passwords, per-owner authorization, database orchestration, retrieval and audit history |
| Python | PDF/DOCX/text extraction, chunking, local lexical or external neural embeddings, grounded answer generation |
| PostgreSQL | User and document metadata, original bytes, text chunks, embedding arrays and generated pgvector columns, conversation history |

## Data model

```mermaid
erDiagram
  USER ||--o{ DOCUMENT : owns
  USER ||--o{ CONVERSATION : asks
  DOCUMENT ||--|| DOCUMENT_FILE : stores
  DOCUMENT ||--o{ CHUNK : contains
  USER {
    uuid Id PK
    string Email UK
    string Name
    string PasswordHash
    string Role
    timestamp CreatedAt
  }
  DOCUMENT {
    uuid Id PK
    uuid OwnerId FK
    string Name
    long Size
    int PageCount
    string EmbeddingVersion
    timestamp CreatedAt
  }
  DOCUMENT_FILE {
    uuid DocumentId PK
    bytes Bytes
  }
  CHUNK {
    uuid Id PK
    uuid DocumentId FK
    int Index
    int Page
    string Text
    float_array Embedding
    vector Vector
  }
  CONVERSATION {
    uuid Id PK
    uuid OwnerId FK
    string Question
    string Answer
    string Mode
    json SourcesJson
    timestamp CreatedAt
  }
```

### Retrieval flow

1. The backend authenticates the request and validates its size and extension.
2. Python extracts text; PDF page numbers are maintained for sourcing, and passages overlap.
3. Python embeds each passage in 384 dimensions. An explicit embedding-space version is stored on the document.
4. .NET commits file bytes, chunks and metadata together.
5. At question time, Python converts the question to a query vector. The API uses parameterized SQL and pgvector cosine ranking. The owner, model version and optional document ID are applied as SQL filters.
6. Selected passages are returned to Python. In local mode it extracts matching sentences. In generative mode it passes only source passages to the configured LLM; prompts require evidence, but are not a guarantee against hallucinations or injection.
7. The .NET API saves the answer with its sources. The UI shows source text and document/page labels. Deleting a document removes its chunks and any stored conversations that cite it.

## API contract

All endpoints are prefixed by /api. Authentication uses an Authorization: Bearer JWT header.

| Method | Route | Purpose |
|---|---|---|
| GET | /health | Database and AI worker health |
| POST | /auth/register | Create an account |
| POST | /auth/login | Sign in |
| POST | /auth/demo | Create an isolated demo account |
| GET | /me | Current identity |
| GET | /documents | List user-owned documents |
| POST | /documents | Multipart upload with field file |
| GET | /documents/{id} | Document metadata |
| GET | /documents/{id}/download | Download original |
| DELETE | /documents/{id} | Delete document and linked conversations |
| GET | /search?q=...&documentId=... | Ranked passages (optional document ID) |
| POST | /chat | JSON question + optional documentId |
| GET | /history | Recent 50 questions |
| DELETE | /history | Clear user conversation history |
| GET | /admin/overview | Non-content system totals (Admin only) |

## Engineering trade-offs

- Authentication and authorization are enforced at the API, not merely in the client.
- No database or AI worker ports are published by Compose. Local web and API bind only to loopback.
- JWT uses an eight-hour lifetime and explicit signing key. Admin account bootstrap is opt-in via environment variables and does not elevate an existing account.
- User data isolation is tested in the smoke test. Demo accounts use random credentials nobody shares; they persist until maintenance cleanup.
- File bytes are separated from document metadata to keep lists lightweight. The database has a 50-file application quota per workspace; concurrent requests can race this MVP quota.
- Local hashing is fast and offline but lexical; neural semantic mode is optional. Database retrieval uses a generated pgvector column and exact ranking, not an approximate index.
- The startup bootstrap is intentionally simple, not a migration strategy. Apply migrations before modifying a database schema in production.
- No OCR, streaming responses, queued indexing, password recovery or subscription billing is included.
