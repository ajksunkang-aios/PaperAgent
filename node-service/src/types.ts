export type LlmProtocol = "openai" | "anthropic";
export type AppLocale = "zh" | "en";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface TextChunk {
  index: number;
  section?: string;
  content: string;
  embedding?: number[];
}

export interface PaperState {
  arxivId: string;
  title: string;
  authors: string[];
  abstract: string;
  publishedDate: string | null;
  pageCount: number;
  fullText: string;
  chunks: TextChunk[];
  pdfBuffer: Buffer;
  protocol: LlmProtocol;
  locale: AppLocale;
  insight: { specVersion: "v1"; markdown: string } | null;
  chatMessages: Array<{ role: "user" | "assistant"; content: string }>;
  createdAt: number;
}
