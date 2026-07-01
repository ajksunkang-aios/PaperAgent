import type { ChatMessage } from "../types.js";
import type { LlmConfig } from "../config/llmConfig.js";
import {
  buildAnthropicMessagesUrl,
  buildChatCompletionsUrl,
  buildEmbeddingsUrl,
  isZhipuHost,
} from "./url.js";
import { describeOpenAiChatResponse, extractGatewayError, extractOpenAiChatContent, extractOpenAiStreamDelta, formatChatEndpointHint } from "./parseResponse.js";

async function* readOpenAiSse(body: ReadableStream<Uint8Array> | null): AsyncGenerator<string> {
  if (!body) return;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload) as unknown;
        const delta = extractOpenAiStreamDelta(json);
        if (delta) yield delta;
      } catch {
        // ignore malformed chunks
      }
    }
  }
}

export async function openAiEmbed(config: LlmConfig, texts: string[]): Promise<number[][]> {
  const endpoint = buildEmbeddingsUrl(config.embeddingBaseUrl || config.baseUrl);
  const body: Record<string, unknown> = {
    model: config.embeddingModel,
    input: texts.length === 1 ? texts[0] : texts,
  };
  // 智谱 embedding-3 可选 dimensions；不传则使用默认 2048
  if (isZhipuHost(endpoint) && config.embeddingModel === "embedding-3") {
    body.dimensions = 1024;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Embedding API error (${response.status}): ${detail}`);
  }
  const data = (await response.json()) as { data: Array<{ embedding: number[] }> };
  return data.data.map((item) => item.embedding);
}

async function collectOpenAiChatStream(config: LlmConfig, messages: ChatMessage[]): Promise<string> {
  let content = "";
  for await (const delta of openAiChatStream(config, messages)) {
    content += delta;
  }
  const trimmed = content.trim();
  if (!trimmed) throw new Error("Chat stream returned empty content");
  return trimmed;
}

function throwChatGatewayError(
  endpoint: string,
  config: LlmConfig,
  data: unknown,
  rawText: string,
  httpStatus: number,
): never {
  const gatewayError = extractGatewayError(data);
  const hint = formatChatEndpointHint(config.baseUrl, endpoint, config.model);
  if (gatewayError) {
    throw new Error(`Chat 网关错误 (HTTP ${httpStatus}): ${gatewayError}\n${hint}`);
  }
  throw new Error(
    `Chat API returned empty content (HTTP ${httpStatus}, ${describeOpenAiChatResponse(data, rawText)})\n${hint}`,
  );
}

export async function openAiChatComplete(config: LlmConfig, messages: ChatMessage[]): Promise<string> {
  const endpoint = buildChatCompletionsUrl(config.baseUrl);
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    stream: false,
    max_tokens: 8192,
  };

  // 智谱等网关：关闭 thinking，避免 content 为空、内容进 reasoning 字段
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
  const rawText = await response.text();
  if (!response.ok) {
    let data: unknown = null;
    try {
      data = JSON.parse(rawText);
    } catch {
      // ignore
    }
    if (data) throwChatGatewayError(endpoint, config, data, rawText, response.status);
    throw new Error(`Chat API error (${response.status}) at ${endpoint}: ${rawText}`);
  }

  let data: unknown;
  try {
    data = JSON.parse(rawText) as unknown;
  } catch {
    throw new Error(`Chat API returned non-JSON at ${endpoint}: ${rawText.slice(0, 200)}`);
  }

  const gatewayError = extractGatewayError(data);
  if (gatewayError) {
    throw new Error(`Chat 网关错误 at ${endpoint}: ${gatewayError}\n${formatChatEndpointHint(config.baseUrl, endpoint, config.model)}`);
  }

  const content = extractOpenAiChatContent(data);
  if (content) return content;

  // 非流式 content 为空时，尝试流式回退
  try {
    return await collectOpenAiChatStream(config, messages);
  } catch (streamError) {
    const streamMsg = streamError instanceof Error ? streamError.message : String(streamError);
    throwChatGatewayError(endpoint, config, data, `${rawText}; stream: ${streamMsg}`, response.status);
  }
}

export async function anthropicChatComplete(config: LlmConfig, messages: ChatMessage[]): Promise<string> {
  const endpoint = buildAnthropicMessagesUrl(config.baseUrl);
  const system = messages.find((m) => m.role === "system")?.content;
  const convo = messages.filter((m) => m.role !== "system").map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 8192,
      system,
      messages: convo,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${detail}`);
  }
  const data = (await response.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const content = data.content?.find((b) => b.type === "text")?.text?.trim();
  if (!content) throw new Error("Anthropic API returned empty content");
  return content;
}

export async function* openAiChatStream(
  config: LlmConfig,
  messages: ChatMessage[],
): AsyncGenerator<string> {
  const endpoint = buildChatCompletionsUrl(config.baseUrl);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      stream: true,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Chat API error (${response.status}): ${detail}`);
  }
  yield* readOpenAiSse(response.body);
}

export async function* anthropicChatStream(
  config: LlmConfig,
  messages: ChatMessage[],
): AsyncGenerator<string> {
  const endpoint = buildAnthropicMessagesUrl(config.baseUrl);
  const system = messages.find((m) => m.role === "system")?.content;
  const convo = messages.filter((m) => m.role !== "system").map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 4096,
      system,
      messages: convo,
      stream: true,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${detail}`);
  }

  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const json = JSON.parse(payload) as {
          type?: string;
          delta?: { type?: string; text?: string };
        };
        if (json.type === "content_block_delta" && json.delta?.text) {
          yield json.delta.text;
        }
      } catch {
        // ignore
      }
    }
  }
}
