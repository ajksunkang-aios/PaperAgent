import type { TextChunk } from "../types.js";

const PYTHON_PDF_URL = process.env.PYTHON_PDF_URL ?? "http://localhost:8001";

interface PythonIngestResponse {
  arxiv_id: string;
  page_count: number;
  full_text: string;
  chunks: Array<{ index: number; section: string | null; content: string }>;
  pdf_base64: string;
}

export async function ingestPdfViaPython(arxivId: string, pdfUrl?: string): Promise<{
  pageCount: number;
  fullText: string;
  chunks: TextChunk[];
  pdfBuffer: Buffer;
}> {
  const response = await fetch(`${PYTHON_PDF_URL}/v1/pdf/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ arxiv_id: arxivId, pdf_url: pdfUrl }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Python PDF service error: ${response.status}`);
  }

  const data = (await response.json()) as PythonIngestResponse;
  return {
    pageCount: data.page_count,
    fullText: data.full_text,
    chunks: data.chunks.map((c) => ({
      index: c.index,
      section: c.section ?? undefined,
      content: c.content,
    })),
    pdfBuffer: Buffer.from(data.pdf_base64, "base64"),
  };
}
