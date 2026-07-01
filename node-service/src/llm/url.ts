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
  return joinApiPath(normalizeChatBaseUrl(baseUrl), "embeddings");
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

/** 智谱官方推荐 Chat 端点（Anthropic 兼容） */
export const ZHIPU_ANTHROPIC_BASE = "https://open.bigmodel.cn/api/anthropic";

/** 智谱 Embedding 端点（OpenAI 兼容） */
export const ZHIPU_EMBEDDING_BASE = "https://open.bigmodel.cn/api/paas/v4";

/** 智谱官方 Embedding 模型编码 */
export const ZHIPU_EMBEDDING_MODELS = ["embedding-2", "embedding-3"] as const;
