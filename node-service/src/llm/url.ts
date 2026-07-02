/** 去掉末尾斜杠 */
export function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

/**
 * 拼接 OpenAI 兼容 API 路径，避免重复追加（如 .../v4/embeddings/embeddings）
 * @param segment 例如 "embeddings" 或 "chat/completions"
 */
export function joinApiPath(baseUrl: string, segment: string): string {
  const base = normalizeBaseUrl(baseUrl);
  const path = segment.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!path) return base;
  if (base.endsWith(`/${path}`)) return base;
  return `${base}/${path}`;
}

/** 修正误填的 embedding / chat 完整路径 */
export function normalizeChatBaseUrl(baseUrl: string): string {
  let base = normalizeBaseUrl(baseUrl);
  const suffixes = ["/chat/completions", "/embeddings", "/completions"];
  for (const suffix of suffixes) {
    if (base.endsWith(suffix)) {
      base = base.slice(0, -suffix.length);
      break;
    }
  }
  return normalizeBaseUrl(base);
}

export function buildEmbeddingsUrl(baseUrl: string): string {
  const normalized = normalizeOllamaEmbedBaseUrl(baseUrl);
  const base = normalizeChatBaseUrl(normalized);
  if (isOllamaEmbedHost(normalized) || isOllamaEmbedHost(base)) {
    if (base.endsWith("/api/embed")) return base;
    return joinApiPath(base, "api/embed");
  }
  return joinApiPath(base, "embeddings");
}

export function buildChatCompletionsUrl(baseUrl: string): string {
  return joinApiPath(normalizeChatBaseUrl(baseUrl), "chat/completions");
}

/** Anthropic: base 可能是 https://api.anthropic.com 或 .../v1 */
export function buildAnthropicMessagesUrl(baseUrl: string): string {
  const base = normalizeBaseUrl(baseUrl);
  if (base.endsWith("/v1/messages")) return base;
  if (base.endsWith("/v1")) return `${base}/messages`;
  return `${base}/v1/messages`;
}

export function isZhipuHost(url: string): boolean {
  return /bigmodel\.cn/i.test(url);
}

export function isZhipuAnthropicHost(url: string): boolean {
  return /open\.bigmodel\.cn\/api\/anthropic/i.test(url);
}

/** Ollama 本地 Embedding：POST /api/embed，body { model, input } */
export function isOllamaEmbedHost(url: string): boolean {
  const normalized = normalizeBaseUrl(url);
  return /:11434\b/.test(normalized) || /\/api\/embed$/i.test(normalized) || /\bollama\b/i.test(normalized);
}

/** Ollama 本地默认 HTTP；https://localhost:11434 会导致 fetch failed */
export function normalizeOllamaEmbedBaseUrl(baseUrl: string): string {
  const normalized = normalizeBaseUrl(baseUrl);
  if (!isOllamaEmbedHost(normalized)) return normalized;
  return normalized.replace(/^https:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, "http://$1$2");
}

/** 智谱官方推荐 Chat 端点（Anthropic 兼容） */
export const ZHIPU_ANTHROPIC_BASE = "https://open.bigmodel.cn/api/anthropic";

/** 智谱 Embedding 端点（OpenAI 兼容） */
export const ZHIPU_EMBEDDING_BASE = "https://open.bigmodel.cn/api/paas/v4";

/** 智谱官方 Embedding 模型编码 */
export const ZHIPU_EMBEDDING_MODELS = ["embedding-2", "embedding-3"] as const;

/** 存储/展示用：Ollama 只保留 host:port，不含 /api/embed */
export function displayEmbeddingBaseUrl(baseUrl: string): string {
  const normalized = normalizeOllamaEmbedBaseUrl(baseUrl);
  if (isOllamaEmbedHost(normalized)) {
    return normalized.replace(/\/api\/embed$/i, "");
  }
  return normalized;
}
