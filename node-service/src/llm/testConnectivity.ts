import type { LlmConfig } from "../config/llmConfig.js";
import { openAiEmbed } from "./protocols.js";
import {
  buildAnthropicMessagesUrl,
  buildChatCompletionsUrl,
  buildEmbeddingsUrl,
  isZhipuHost,
  ZHIPU_EMBEDDING_MODELS,
} from "./url.js";
import { extractGatewayError, extractOpenAiChatContent } from "./parseResponse.js";

function truncateError(error: unknown, max = 280): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.length > max ? `${message.slice(0, max)}...` : message;
}

function isModelNotFoundError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('"code":"1211"') ||
    message.includes("1211") ||
    message.includes("模型不存在") ||
    message.includes("model") && (message.includes("404") || message.includes("not found"))
  );
}

function zhipuEmbeddingHint(): string {
  return "智谱 Embedding 模型请使用 embedding-2 或 embedding-3，并在开放平台确认 API Key 已开通 Embedding 权限。";
}

export interface ConnectivityProbe {
  ok: boolean;
  latencyMs: number;
  model?: string;
  endpoint?: string;
  preview?: string;
  dimensions?: number;
  hint?: string;
  error?: string;
}

export interface ConnectivityTestResult {
  chat: ConnectivityProbe;
  embedding: ConnectivityProbe;
}

async function testOpenAiChat(config: LlmConfig): Promise<ConnectivityProbe> {
  const endpoint = buildChatCompletionsUrl(config.baseUrl);
  const started = Date.now();

  const body: Record<string, unknown> = {
    model: config.model,
    messages: [{ role: "user", content: "Reply with exactly: ok" }],
    max_tokens: 16,
    stream: false,
  };
  if (isZhipuHost(config.baseUrl)) {
    body.thinking = { type: "disabled" };
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const latencyMs = Date.now() - started;
  const rawText = await response.text();

  let data: unknown = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    // ignore
  }

  if (!response.ok) {
    const gatewayError = data ? extractGatewayError(data) : null;
    throw new Error(
      gatewayError
        ? `HTTP ${response.status}: ${gatewayError}\nendpoint: ${endpoint}`
        : `HTTP ${response.status}: ${rawText}\nendpoint: ${endpoint}`,
    );
  }

  if (data) {
    const gatewayError = extractGatewayError(data);
    if (gatewayError) {
      throw new Error(`Gateway error: ${gatewayError}\nendpoint: ${endpoint}, model: ${config.model}`);
    }
  }

  const preview =
    (data ? extractOpenAiChatContent(data) : null)?.slice(0, 80) ?? "(empty)";

  if (preview === "(empty)") {
    throw new Error(
      `Chat 返回空内容\nendpoint: ${endpoint}\nmodel: ${config.model}\nraw: ${rawText.slice(0, 200)}`,
    );
  }

  return {
    ok: true,
    latencyMs,
    model: config.model,
    endpoint,
    preview,
  };
}

async function testAnthropicChat(config: LlmConfig): Promise<ConnectivityProbe> {
  const endpoint = buildAnthropicMessagesUrl(config.baseUrl);
  const started = Date.now();

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 16,
      messages: [{ role: "user", content: "Reply with exactly: ok" }],
    }),
  });

  const latencyMs = Date.now() - started;
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`HTTP ${response.status}: ${detail}`);
  }

  const data = (await response.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const preview =
    data.content?.find((block) => block.type === "text")?.text?.trim().slice(0, 80) || "(empty)";

  return {
    ok: true,
    latencyMs,
    model: config.model,
    endpoint,
    preview,
  };
}

async function testEmbedding(config: LlmConfig): Promise<ConnectivityProbe> {
  const endpoint = buildEmbeddingsUrl(config.embeddingBaseUrl || config.baseUrl);
  const started = Date.now();
  const isZhipu = isZhipuHost(endpoint);

  const modelsToTry = isZhipu
    ? [...new Set([config.embeddingModel, ...ZHIPU_EMBEDDING_MODELS])]
    : [config.embeddingModel];

  let lastError: unknown;
  for (const model of modelsToTry) {
    try {
      const vectors = await openAiEmbed({ ...config, embeddingModel: model }, ["connectivity test"]);
      const dimensions = vectors[0]?.length ?? 0;
      if (!dimensions) throw new Error("Embedding response is empty");

      const usedFallback = model !== config.embeddingModel;
      return {
        ok: true,
        latencyMs: Date.now() - started,
        model,
        endpoint,
        dimensions,
        preview: usedFallback ? `fallback 成功, dim=${dimensions}` : `vector dim=${dimensions}`,
        hint: usedFallback
          ? `建议将 EMBEDDING_MODEL 改为 ${model}（${config.embeddingModel} 当前账号不可用）`
          : isZhipu
            ? zhipuEmbeddingHint()
            : undefined,
      };
    } catch (error) {
      lastError = error;
      if (!isZhipu || !isModelNotFoundError(error)) break;
    }
  }

  throw lastError;
}

export async function testLlmConnectivity(config: LlmConfig): Promise<ConnectivityTestResult> {
  const chatStarted = Date.now();
  let chat: ConnectivityProbe;
  try {
    chat =
      config.protocol === "anthropic"
        ? await testAnthropicChat(config)
        : await testOpenAiChat(config);
  } catch (error) {
    chat = {
      ok: false,
      latencyMs: Date.now() - chatStarted,
      model: config.model,
      endpoint: buildChatCompletionsUrl(config.baseUrl),
      error: truncateError(error),
    };
  }

  const embedStarted = Date.now();
  let embedding: ConnectivityProbe;
  try {
    embedding = await testEmbedding(config);
  } catch (error) {
    const endpoint = buildEmbeddingsUrl(config.embeddingBaseUrl || config.baseUrl);
    const isZhipu = isZhipuHost(endpoint);
    embedding = {
      ok: false,
      latencyMs: Date.now() - embedStarted,
      model: config.embeddingModel,
      endpoint,
      error: truncateError(error),
      hint: isZhipu ? zhipuEmbeddingHint() : undefined,
    };
  }

  return { chat, embedding };
}
