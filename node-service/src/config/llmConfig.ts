import { applyEnvToProcess, loadEnvFileIntoProcess, parseEnv, readEnvFile, upsertEnvKeys } from "./envFile.js";
import { isZhipuAnthropicHost, normalizeOllamaEmbedBaseUrl, displayEmbeddingBaseUrl, ZHIPU_EMBEDDING_BASE } from "../llm/url.js";

export type LlmProtocol = "openai" | "anthropic";

export interface LlmConfig {
  protocol: LlmProtocol;
  apiKey: string;
  baseUrl: string;
  model: string;
  embeddingModel: string;
  embeddingBaseUrl: string;
}

export interface LlmConfigPublic {
  protocol: LlmProtocol;
  apiKeyMasked: string;
  hasApiKey: boolean;
  baseUrl: string;
  model: string;
  embeddingModel: string;
  embeddingBaseUrl: string;
}

const DEFAULTS: LlmConfig = {
  protocol: "openai",
  apiKey: "",
  baseUrl: "http://localhost:8888/v1",
  model: "MiniMax-M2.7",
  embeddingModel: "text-embedding-3-small",
  embeddingBaseUrl: "",
};

function defaultEmbeddingBaseUrl(baseUrl: string): string {
  if (process.env.EMBEDDING_BASE_URL) return process.env.EMBEDDING_BASE_URL;
  if (isZhipuAnthropicHost(baseUrl)) return ZHIPU_EMBEDDING_BASE;
  return baseUrl;
}

function fromProcessEnv(): LlmConfig {
  const protocol = (process.env.LLM_PROTOCOL as LlmProtocol) || DEFAULTS.protocol;
  const baseUrl = process.env.OPENAI_BASE_URL || DEFAULTS.baseUrl;
  return {
    protocol: protocol === "anthropic" ? "anthropic" : "openai",
    apiKey: process.env.OPENAI_API_KEY || "",
    baseUrl,
    model: process.env.OPENAI_MODEL || DEFAULTS.model,
    embeddingModel: process.env.EMBEDDING_MODEL || DEFAULTS.embeddingModel,
    embeddingBaseUrl: defaultEmbeddingBaseUrl(baseUrl),
  };
}

export function getLlmConfig(): LlmConfig {
  return fromProcessEnv();
}

export function getPublicLlmConfig(): LlmConfigPublic {
  const config = getLlmConfig();
  return {
    protocol: config.protocol,
    apiKeyMasked: config.apiKey ? mask(config.apiKey) : "",
    hasApiKey: Boolean(config.apiKey),
    baseUrl: config.baseUrl,
    model: config.model,
    embeddingModel: config.embeddingModel,
    embeddingBaseUrl: displayEmbeddingBaseUrl(config.embeddingBaseUrl || config.baseUrl),
  };
}

export function resolveLlmConfig(input: Partial<LlmConfig> & { apiKey?: string }): LlmConfig {
  const current = getLlmConfig();
  const embeddingBaseUrlRaw =
    input.embeddingBaseUrl?.trim() ||
    (input.baseUrl && isZhipuAnthropicHost(input.baseUrl.trim()) ? ZHIPU_EMBEDDING_BASE : undefined) ||
    input.baseUrl?.trim() ||
    current.embeddingBaseUrl ||
    (isZhipuAnthropicHost(current.baseUrl) ? ZHIPU_EMBEDDING_BASE : current.baseUrl);

  return {
    protocol: input.protocol ?? current.protocol,
    apiKey: input.apiKey !== undefined && input.apiKey !== "" ? input.apiKey : current.apiKey,
    baseUrl: input.baseUrl?.trim() || current.baseUrl,
    model: input.model?.trim() || current.model,
    embeddingModel: input.embeddingModel?.trim() || current.embeddingModel,
    embeddingBaseUrl: displayEmbeddingBaseUrl(
      normalizeOllamaEmbedBaseUrl(embeddingBaseUrlRaw),
    ),
  };
}

export function saveLlmConfig(input: Partial<LlmConfig> & { apiKey?: string }): LlmConfigPublic {
  const next = resolveLlmConfig(input);
  const current = getLlmConfig();

  const updates: Record<string, string> = {
    LLM_PROTOCOL: next.protocol,
    OPENAI_BASE_URL: next.baseUrl,
    OPENAI_MODEL: next.model,
    EMBEDDING_MODEL: next.embeddingModel,
    EMBEDDING_BASE_URL: next.embeddingBaseUrl,
  };
  if (input.apiKey !== undefined && input.apiKey !== "") {
    updates.OPENAI_API_KEY = next.apiKey;
  } else if (current.apiKey) {
    updates.OPENAI_API_KEY = current.apiKey;
  }

  upsertEnvKeys(updates);
  applyEnvToProcess(updates);
  return getPublicLlmConfig();
}

export function initLlmConfig(): void {
  loadEnvFileIntoProcess();
}

function mask(value: string): string {
  if (value.length <= 8) return "********";
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

export type ConfigPresetId = "openai" | "anthropic" | "zhipu" | "ollama";

export function getEnvPresets(): Record<LlmProtocol, Partial<LlmConfig>> {
  return {
    openai: {
      protocol: "openai",
      baseUrl: "http://your-internal-gateway:8888/v1",
      model: "MiniMax-M2.7",
      embeddingModel: "text-embedding-3-small",
      embeddingBaseUrl: "http://your-internal-gateway:8888/v1",
    },
    anthropic: {
      protocol: "anthropic",
      baseUrl: "https://api.anthropic.com",
      model: "claude-3-5-sonnet-latest",
      embeddingModel: "text-embedding-3-small",
      embeddingBaseUrl: "http://your-internal-gateway:8888/v1",
    },
  };
}

export function getAllPresets(): Record<ConfigPresetId, Partial<LlmConfig>> {
  return {
    ...getEnvPresets(),
    zhipu: {
      protocol: "anthropic",
      baseUrl: "https://open.bigmodel.cn/api/anthropic",
      model: "glm-5",
      embeddingModel: "embedding-2",
      embeddingBaseUrl: "https://open.bigmodel.cn/api/paas/v4",
    },
    ollama: {
      protocol: "openai",
      baseUrl: "http://localhost:8888/v1",
      model: "MiniMax-M2.7",
      embeddingModel: "qwen3-embedding",
      embeddingBaseUrl: "http://localhost:11434",
    },
  };
}

export function validateLlmConfig(config: LlmConfig): string | null {
  if (!config.apiKey) return "OPENAI_API_KEY 未配置";
  if (!config.baseUrl) return "OPENAI_BASE_URL 未配置";
  if (!config.model) return "OPENAI_MODEL 未配置";
  return null;
}

export { parseEnv, readEnvFile };
