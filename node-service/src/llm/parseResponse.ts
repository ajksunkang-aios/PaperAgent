type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : null;
}

function asString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractTextFromContentField(content: unknown): string | null {
  const direct = asString(content);
  if (direct) return direct;

  if (!Array.isArray(content)) return null;
  const parts: string[] = [];
  for (const item of content) {
    const record = asRecord(item);
    if (!record) continue;
    const text =
      asString(record.text) ??
      asString(record.content) ??
      asString(record.value) ??
      asString(record.output_text);
    if (text) parts.push(text);
  }
  return parts.length > 0 ? parts.join("\n") : null;
}

function extractFromMessage(message: unknown): string | null {
  const record = asRecord(message);
  if (!record) return asString(message);

  const fromContent = extractTextFromContentField(record.content);
  if (fromContent) return fromContent;

  return (
    asString(record.text) ??
    asString(record.output_text) ??
    asString(record.reasoning_content) ??
    asString(record.reasoning) ??
    asString(record.reply)
  );
}

function extractFromChoice(choice: unknown): string | null {
  const record = asRecord(choice);
  if (!record) return null;

  const fromMessage = extractFromMessage(record.message);
  if (fromMessage) return fromMessage;

  const fromDelta = extractFromMessage(record.delta);
  if (fromDelta) return fromDelta;

  const messages = record.messages;
  if (Array.isArray(messages)) {
    for (const item of messages) {
      const text = extractFromMessage(item);
      if (text) return text;
    }
  }

  return (
    asString(record.text) ??
    asString(record.content) ??
    asString(record.reply) ??
    asString(record.answer)
  );
}

function* responseLayers(data: unknown): Generator<JsonRecord> {
  const seen = new Set<object>();
  const queue: unknown[] = [data];

  while (queue.length > 0) {
    const current = queue.shift();
    const record = asRecord(current);
    if (!record || seen.has(record)) continue;
    seen.add(record);
    yield record;

    for (const key of ["data", "result", "output", "response", "body", "payload"]) {
      const nested = record[key];
      if (nested && typeof nested === "object") queue.push(nested);
    }
  }
}

function extractFromLayer(record: JsonRecord): string | null {
  const choices = record.choices;
  if (Array.isArray(choices)) {
    for (const choice of choices) {
      const text = extractFromChoice(choice);
      if (text) return text;
    }
  }

  const output = record.output;
  if (Array.isArray(output)) {
    for (const item of output) {
      const text = extractFromMessage(item) ?? extractTextFromContentField(item);
      if (text) return text;
    }
  }

  const direct =
    extractFromMessage(record.message) ??
    asString(record.content) ??
    asString(record.text) ??
    asString(record.reply) ??
    asString(record.answer) ??
    asString(record.output_text) ??
    asString(record.generated_text);

  if (direct) return direct;

  const result = record.result;
  if (typeof result === "string") return asString(result);
  const resultRecord = asRecord(result);
  if (resultRecord) {
    return (
      asString(resultRecord.content) ??
      asString(resultRecord.text) ??
      asString(resultRecord.reply)
    );
  }

  return null;
}

export function extractOpenAiChatContent(data: unknown): string | null {
  if (extractGatewayError(data)) return null;

  for (const layer of responseLayers(data)) {
    const text = extractFromLayer(layer);
    if (text) return text;
  }
  return null;
}

/** 内部网关常见：{ code, msg, success:false }，HTTP 仍可能是 200 */
export function extractGatewayError(data: unknown): string | null {
  for (const layer of responseLayers(data)) {
    if (layer.success === false || layer.success === "false") {
      const msg =
        asString(layer.msg) ??
        asString(layer.message) ??
        asString(layer.error) ??
        asString(layer.detail);
      const code = layer.code;
      if (msg) return code !== undefined ? `${msg} (code=${code})` : msg;
      if (code !== undefined) return `gateway error (code=${code})`;
    }

    const errCode = layer.error_code ?? layer.errCode;
    if (errCode !== undefined && errCode !== 0 && errCode !== "0") {
      const msg = asString(layer.error_msg) ?? asString(layer.msg);
      if (msg) return `${msg} (error_code=${errCode})`;
    }
  }
  return null;
}

export function formatChatEndpointHint(baseUrl: string, endpoint: string, model: string): string {
  const isZhipuAnthropic = /open\.bigmodel\.cn\/api\/anthropic/i.test(baseUrl);
  return (
    `请求地址: ${endpoint}\n` +
    `OPENAI_BASE_URL: ${baseUrl}\n` +
    `OPENAI_MODEL: ${model}\n` +
    (isZhipuAnthropic
      ? "提示: 智谱官方推荐 Anthropic 兼容端点 https://open.bigmodel.cn/api/anthropic ，Embedding 仍用 .../paas/v4 。"
      : "提示: BASE_URL 应为 Chat 根路径（如 https://open.bigmodel.cn/api/anthropic 或 http://gateway:8888/v1），不要填 /embeddings 。")
  );
}

export function describeOpenAiChatResponse(data: unknown, rawText?: string): string {
  const root = asRecord(data);
  if (!root) {
    return rawText ? `non-object response: ${rawText.slice(0, 240)}` : "non-object response";
  }

  const choice = Array.isArray(root.choices) ? asRecord(root.choices[0]) : null;
  const choiceKeys = choice ? Object.keys(choice).join(", ") : "none";
  const message = choice ? asRecord(choice.message) : null;
  const finishReason = asString(choice?.finish_reason) ?? "unknown";
  const choicesLen = Array.isArray(root.choices) ? root.choices.length : 0;
  const rootKeys = Object.keys(root).join(", ");
  const msgKeys = message ? Object.keys(message).join(", ") : "no message";

  const snippet = rawText
    ? `, raw=${rawText.slice(0, 320).replace(/\s+/g, " ")}`
    : `, json=${JSON.stringify(root).slice(0, 320)}`;

  return `root keys=[${rootKeys}], choices_len=${choicesLen}, choice keys=[${choiceKeys}], finish_reason=${finishReason}, message keys=[${msgKeys}]${snippet}`;
}

export function extractOpenAiStreamDelta(payload: unknown): string | null {
  const record = asRecord(payload);
  if (!record) return null;

  const choice = asRecord(Array.isArray(record.choices) ? record.choices[0] : null);
  if (!choice) return null;

  const delta = asRecord(choice.delta);
  if (delta) {
    // 流式只取 delta 增量字段；勿用 messages[]（常为累计全文）或 reasoning_content（易与 content 重复）
    return (
      asString(delta.content) ??
      asString(delta.text) ??
      extractTextFromContentField(delta.content)
    );
  }

  return null;
}

/**
 * 将网关返回的 chunk 规范为增量文本（处理累计全文、重复 chunk、边界重叠）
 */
export function normalizeStreamDelta(accumulated: string, chunk: string): string {
  if (!chunk) return "";
  if (!accumulated) return chunk;
  if (chunk === accumulated) return "";
  if (accumulated.endsWith(chunk)) return "";
  if (chunk.startsWith(accumulated)) return chunk.slice(accumulated.length);
  if (accumulated.startsWith(chunk)) return "";

  const maxOverlap = Math.min(accumulated.length, chunk.length);
  for (let overlap = maxOverlap; overlap > 0; overlap -= 1) {
    if (accumulated.endsWith(chunk.slice(0, overlap))) {
      return chunk.slice(overlap);
    }
  }
  return chunk;
}
