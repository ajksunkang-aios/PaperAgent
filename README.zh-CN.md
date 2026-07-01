# 如果论文能说话

> [English README](./README.md)

每日论文阅读工具：输入 arXiv URL，在网页同步阅读 PDF，生成 SPEC Markdown 洞察，并与论文对话。

## 架构

- **web** (Next.js): 前端页面，支持中英文切换
- **node-service** (Express): Session、LLM、RAG Chat、SPEC 生成
- **python-service** (FastAPI + pypdf): arXiv PDF 下载与文本分块

## 三步功能

1. **PDF 同步显示**：加载 URL 后，通过 session 在后端缓存 PDF，前端用 PDF.js 渲染
2. **SPEC Markdown**：按 `PaperInsightSpec v1` 流式生成洞察
3. **Chat**：Embedding + RAG 检索论文片段，多轮对话

## 语言 / 国际化

- 首页右上角 **中文 / English** 切换界面语言
- **英文模式**：界面、SPEC 洞察、对话回复均为英文
- **中文模式**：界面与 LLM 输出以中文为主
- 语言通过 `X-Locale` 请求头传递，并保存在论文 session 中

## 本地启动

### 1. Python PDF 服务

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
cp ../.env.example ../.env   # 填入至少一个 LLM API Key
npm run dev
```

### 3. Web 前端

```bash
cd web
npm install
npm run dev
```

打开 http://localhost:3000

## 环境变量

复制 `.env.example` 为项目根目录 `.env`：

### 智谱 GLM 官方（推荐，Anthropic 兼容 Chat）

```env
LLM_PROTOCOL=anthropic
OPENAI_API_KEY=<智谱 API Key>
OPENAI_BASE_URL=https://open.bigmodel.cn/api/anthropic
OPENAI_MODEL=glm-5
EMBEDDING_BASE_URL=https://open.bigmodel.cn/api/paas/v4
EMBEDDING_MODEL=embedding-2
```

> Chat 走 Anthropic 兼容端点 `/api/anthropic`；Embedding 仍走 OpenAI 兼容 `/api/paas/v4`。

### OpenAI 兼容网关（内部测试）

```env
LLM_PROTOCOL=openai
OPENAI_API_KEY=<内部key>
OPENAI_BASE_URL=http://your-internal-gateway:8888/v1
OPENAI_MODEL=MiniMax-M2.7
EMBEDDING_BASE_URL=http://your-internal-gateway:8888/v1
EMBEDDING_MODEL=text-embedding-3-small
```

### Anthropic 官方

```env
LLM_PROTOCOL=anthropic
OPENAI_API_KEY=sk-ant-xxxxxxxx
OPENAI_BASE_URL=https://api.anthropic.com
OPENAI_MODEL=claude-3-5-sonnet-latest
EMBEDDING_BASE_URL=http://your-internal-gateway:8888/v1
EMBEDDING_MODEL=text-embedding-3-small
```

> Anthropic 无原生 Embedding，RAG 需单独配置 `EMBEDDING_BASE_URL` 指向 OpenAI 兼容网关。

### Web 页面配置

首页展开 **「模型配置」** 面板，可直接填写并 **保存到 .env**（写入项目根目录，立即生效，无需重启 Node）。

| API | 说明 |
|-----|------|
| `GET /api/config/llm` | 读取当前配置（Key 脱敏） |
| `PUT /api/config/llm` | 保存配置到 `.env` |
| `POST /api/config/llm/test` | 测试 Chat 模型与 Embedding 连通性 |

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

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/paper/load` | 加载 arXiv 论文（body: `{ url, locale? }`） |
| GET | `/api/paper/pdf` | 获取 PDF（需 session cookie） |
| GET | `/api/paper/insight` | SSE 流式 SPEC 洞察 |
| POST | `/api/paper/chat` | SSE 流式对话 |

请求头：`X-Session-Id`、`X-Locale`（`zh` | `en`）

## 说明

- 无持久化：单 session 单论文，刷新或「新论文」即清空
- 多模态：暂未实现，Python 侧可后续扩展
- Step 2/3 需要有效的 LLM API Key
