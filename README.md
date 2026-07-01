# If Papers Could Talk

> [中文 README](./README.zh-CN.md)

Daily paper reading tool: enter an arXiv URL, read the PDF in sync in the browser, generate SPEC Markdown insights, and chat with the paper.

## Architecture

- **web** (Next.js): frontend UI with Chinese / English locale switch
- **node-service** (Express): session, LLM, RAG chat, SPEC generation
- **python-service** (FastAPI + pypdf): arXiv PDF download and text chunking

## Three-step workflow

1. **Synced PDF view**: load a URL, cache PDF on the backend by session, render with PDF.js in the browser
2. **SPEC Markdown**: stream insights following `PaperInsightSpec v1`
3. **Chat**: embedding + RAG over paper chunks for multi-turn Q&A

## Language / locale

- Use the **中文 / English** switch in the top-right of the homepage
- **English mode**: UI, SPEC insight, and chat replies are in English
- **Chinese mode**: UI and LLM outputs are primarily in Chinese
- Locale is sent via `X-Locale` header and stored on the paper session

## Local setup

### 1. Python PDF service

```bash
cd python-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```

### 2. Node API

```bash
cd node-service
npm install
cp ../.env.example ../.env   # add at least one LLM API key
npm run dev
```

### 3. Web frontend

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3000

## Environment variables

Copy `.env.example` to `.env` at the project root:

### Zhipu GLM (recommended — Anthropic-compatible Chat)

```env
LLM_PROTOCOL=anthropic
OPENAI_API_KEY=<Zhipu API Key>
OPENAI_BASE_URL=https://open.bigmodel.cn/api/anthropic
OPENAI_MODEL=glm-5
EMBEDDING_BASE_URL=https://open.bigmodel.cn/api/paas/v4
EMBEDDING_MODEL=embedding-2
```

> Chat uses the Anthropic-compatible endpoint `/api/anthropic`; embedding uses OpenAI-compatible `/api/paas/v4`.

### OpenAI-compatible gateway (internal testing)

```env
LLM_PROTOCOL=openai
OPENAI_API_KEY=<internal key>
OPENAI_BASE_URL=http://your-internal-gateway:8888/v1
OPENAI_MODEL=MiniMax-M2.7
EMBEDDING_BASE_URL=http://your-internal-gateway:8888/v1
EMBEDDING_MODEL=text-embedding-3-small
```

### Anthropic official

```env
LLM_PROTOCOL=anthropic
OPENAI_API_KEY=sk-ant-xxxxxxxx
OPENAI_BASE_URL=https://api.anthropic.com
OPENAI_MODEL=claude-3-5-sonnet-latest
EMBEDDING_BASE_URL=http://your-internal-gateway:8888/v1
EMBEDDING_MODEL=text-embedding-3-small
```

> Anthropic has no native embedding API — configure `EMBEDDING_BASE_URL` to an OpenAI-compatible gateway for RAG.

### Web UI configuration

Expand **Model settings** on the homepage to edit and **Save to .env** (writes to project root, applied immediately without restarting Node).

| API | Description |
|-----|-------------|
| `GET /api/config/llm` | Read current config (key masked) |
| `PUT /api/config/llm` | Save config to `.env` |
| `POST /api/config/llm/test` | Test Chat and Embedding connectivity |

## Docker (optional)

```bash
docker compose up --build
```

## CI / Deploy

GitHub Actions workflows under `.github/workflows/`:

| Workflow | Trigger | Purpose |
|----------|---------|---------|
| `ci.yml` | push / PR to `main` | Build Python, Node, Web; run integration smoke test |
| `deploy.yml` | push to `main` | Deploy static frontend to **GitHub Pages** |

### Enable GitHub Pages

1. Repo **Settings → Pages → Build and deployment → Source**: select **GitHub Actions**
2. Push to `main`; after `Deploy` succeeds, open `https://<user>.github.io/PaperAgent/`
3. Optional: set repository variable **`NEXT_PUBLIC_API_URL`** to your deployed Node API URL so PDF / chat work in production (otherwise the UI loads but API calls target localhost)

## API overview

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/paper/load` | Load arXiv paper (`{ url, locale? }`) |
| GET | `/api/paper/pdf` | Get PDF (requires session cookie) |
| GET | `/api/paper/insight` | SSE stream SPEC insight |
| POST | `/api/paper/chat` | SSE stream chat |

Headers: `X-Session-Id`, `X-Locale` (`zh` | `en`)

## Notes

- No persistence: one session, one paper; refresh or **New paper** clears state
- Multimodal: not implemented yet; can be extended in the Python service
- Steps 2 & 3 require a valid LLM API key
