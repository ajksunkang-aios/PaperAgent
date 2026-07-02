import { messages } from "@/lib/i18n/messages";

export type LlmProtocol = "openai" | "anthropic";
export type Locale = "zh" | "en";

export interface PaperMeta {
  sessionId: string;
  arxivId: string;
  title: string;
  authors: string[];
  abstract: string;
  pageCount: number;
  chunkCount: number;
  protocol: LlmProtocol;
  locale?: Locale;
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

export type ConfigPresetId = "openai" | "anthropic" | "zhipu" | "ollama";

export interface LlmConfigPresets {
  openai: Partial<LlmConfigPublic>;
  anthropic: Partial<LlmConfigPublic>;
}

export interface AllLlmConfigPresets extends LlmConfigPresets {
  zhipu: Partial<LlmConfigPublic>;
  ollama: Partial<LlmConfigPublic>;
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

export type LlmConfigInput = {
  protocol?: LlmProtocol;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  embeddingModel?: string;
  embeddingBaseUrl?: string;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const SSE_TIMEOUT_MS = 180_000;

let activeSessionId: string | null = null;
let activeLocale: Locale = "zh";

export function setActiveSessionId(sessionId: string | null): void {
  activeSessionId = sessionId;
}

export function setActiveLocale(locale: Locale): void {
  activeLocale = locale;
}

export function getActiveLocale(): Locale {
  return activeLocale;
}

export function getActiveSessionId(): string | null {
  return activeSessionId;
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...extra, "X-Locale": activeLocale };
  if (activeSessionId) headers["X-Session-Id"] = activeSessionId;
  return headers;
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string; message?: string };
    return data.error ?? data.message ?? response.statusText;
  } catch {
    return response.statusText;
  }
}

export async function loadPaper(url: string, locale?: Locale): Promise<PaperMeta> {
  if (locale) setActiveLocale(locale);
  const response = await fetch(`${API_URL}/api/paper/load`, {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({ url, locale: locale ?? activeLocale }),
  });
  if (!response.ok) throw new Error(await parseError(response));
  const meta = (await response.json()) as PaperMeta;
  setActiveSessionId(meta.sessionId);
  return meta;
}

export function pdfUrl(): string {
  return `${API_URL}/api/paper/pdf`;
}

export async function resetPaper(): Promise<void> {
  await fetch(`${API_URL}/api/paper/reset`, {
    method: "POST",
    headers: buildHeaders(),
    credentials: "include",
  });
  setActiveSessionId(null);
}

function parseContentDispositionFilename(header: string | null): string | null {
  if (!header) return null;
  const utf8 = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8?.[1]) return decodeURIComponent(utf8[1]);
  const plain = header.match(/filename="([^"]+)"/i);
  return plain?.[1] ?? null;
}

export async function downloadPaperNotes(input: {
  insight?: string;
  chatMessages: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<string> {
  const response = await fetch(`${API_URL}/api/paper/export`, {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await parseError(response));

  const markdown = await response.text();
  const filename =
    parseContentDispositionFilename(response.headers.get("Content-Disposition")) ?? "paper-notes.md";
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
  return filename;
}

export async function fetchLlmConfig(): Promise<{
  config: LlmConfigPublic;
  presets: LlmConfigPresets;
  allPresets: AllLlmConfigPresets;
}> {
  const response = await fetch(`${API_URL}/api/config/llm`, {
    headers: buildHeaders(),
    credentials: "include",
  });
  if (!response.ok) throw new Error(await parseError(response));
  return response.json() as Promise<{
    config: LlmConfigPublic;
    presets: LlmConfigPresets;
    allPresets: AllLlmConfigPresets;
  }>;
}

export async function saveLlmConfig(input: LlmConfigInput): Promise<LlmConfigPublic> {
  const response = await fetch(`${API_URL}/api/config/llm`, {
    method: "PUT",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await parseError(response));
  const data = (await response.json()) as { config: LlmConfigPublic };
  return data.config;
}

export async function testLlmConnectivity(input: LlmConfigInput): Promise<ConnectivityTestResult> {
  const response = await fetch(`${API_URL}/api/config/llm/test`, {
    method: "POST",
    headers: buildHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await parseError(response));
  const data = (await response.json()) as { result: ConnectivityTestResult };
  return data.result;
}

function parseSseEvent(raw: string): { type: string; content?: string; message?: string } | null {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return null;

  const dataLines = normalized
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim());

  if (dataLines.length === 0) return null;
  const payloadText = dataLines.join("\n");
  if (!payloadText || payloadText === "[DONE]") return null;

  try {
    return JSON.parse(payloadText) as { type: string; content?: string; message?: string };
  } catch {
    return null;
  }
}

function handleSsePayload(payload: { type: string; content?: string; message?: string }, options: {
  onDelta?: (text: string) => void;
  onComplete?: (text: string) => void;
}): boolean {
  if (payload.type === "complete" && payload.content) {
    if (options.onComplete) options.onComplete(payload.content);
    else options.onDelta?.(payload.content);
    return true;
  }
  if (payload.type === "delta" && payload.content) {
    options.onDelta?.(payload.content);
    return true;
  }
  if (payload.type === "error") {
    throw new Error(payload.message ?? "Stream error");
  }
  return false;
}

export async function consumeSse(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    onDelta?: (text: string) => void;
    onComplete?: (text: string) => void;
    timeoutMs?: number;
  },
): Promise<void> {
  if (!options.onDelta && !options.onComplete) {
    throw new Error("consumeSse requires onDelta or onComplete");
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), options.timeoutMs ?? SSE_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers: buildHeaders(options.body ? { "Content-Type": "application/json" } : undefined),
      credentials: "include",
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(await parseError(response));
    if (!response.body) throw new Error("No response body");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let received = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\n\n|\r\n\r\n/);
      buffer = parts.pop() ?? "";

      for (const part of parts) {
        const payload = parseSseEvent(part);
        if (!payload) continue;
        if (handleSsePayload(payload, options)) received = true;
      }
    }

    const tail = parseSseEvent(buffer);
    if (tail && handleSsePayload(tail, options)) received = true;

    if (!received) {
      throw new Error(messages[activeLocale].errors.emptySse);
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(messages[activeLocale].errors.timeout);
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

export { API_URL };
