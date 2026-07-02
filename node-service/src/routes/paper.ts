import type { Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { ingestPdfViaPython } from "../clients/pythonPdf.js";
import { generateInsightMarkdown } from "../insight/generate.js";
import { localeFromRequest, type AppLocale } from "../i18n/locale.js";
import { getProvider } from "../llm/provider.js";
import { createSession, deleteSession, getSession, updateSession } from "../session/store.js";
import { fetchArxivMetadata, parseArxivUrl } from "../utils/arxiv.js";
import { composePaperNotes, exportFilename, hasExportableContent } from "../export/composeNotes.js";

const SESSION_COOKIE = "paper_session";

export function getSessionId(req: Request): string | undefined {
  return (req.cookies?.[SESSION_COOKIE] as string | undefined) ?? (req.headers["x-session-id"] as string | undefined);
}

function setSessionCookie(res: Response, sessionId: string): void {
  res.cookie(SESSION_COOKIE, sessionId, { httpOnly: true, sameSite: "lax", maxAge: 86_400_000 });
}

export async function loadPaper(req: Request, res: Response): Promise<void> {
  const { url, locale: bodyLocale } = req.body as { url?: string; locale?: AppLocale };
  const locale = localeFromRequest(req.headers as Record<string, unknown>, { locale: bodyLocale });
  if (!url) {
    res.status(400).json({ error: "url is required" });
    return;
  }

  const arxivId = parseArxivUrl(url);
  if (!arxivId) {
    res.status(400).json({ error: "Invalid arXiv URL" });
    return;
  }

  try {
    const metadata = await fetchArxivMetadata(arxivId);
    const pdfData = await ingestPdfViaPython(arxivId, metadata.pdfUrl);
    const provider = getProvider();

    const sessionId = uuidv4();
    createSession(sessionId, {
      arxivId,
      title: metadata.title,
      authors: metadata.authors,
      abstract: metadata.abstract,
      publishedDate: metadata.publishedDate,
      pageCount: pdfData.pageCount,
      fullText: pdfData.fullText,
      chunks: pdfData.chunks,
      pdfBuffer: pdfData.pdfBuffer,
      protocol: provider.protocol,
      locale,
      insight: null,
      chatMessages: [],
    });

    setSessionCookie(res, sessionId);
    res.json({
      sessionId,
      arxivId,
      title: metadata.title,
      authors: metadata.authors,
      abstract: metadata.abstract,
      publishedDate: metadata.publishedDate,
      pageCount: pdfData.pageCount,
      chunkCount: pdfData.chunks.length,
      protocol: provider.protocol,
      locale,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Failed to load paper" });
  }
}

export function getPaperMeta(req: Request, res: Response): void {
  const sessionId = getSessionId(req);
  if (!sessionId) {
    res.status(404).json({ error: "No active session" });
    return;
  }
  const paper = getSession(sessionId);
  if (!paper) {
    res.status(404).json({ error: "Session expired" });
    return;
  }

  res.json({
    arxivId: paper.arxivId,
    title: paper.title,
    authors: paper.authors,
    abstract: paper.abstract,
    publishedDate: paper.publishedDate,
    pageCount: paper.pageCount,
    chunkCount: paper.chunks.length,
    protocol: paper.protocol,
    hasInsight: Boolean(paper.insight?.markdown),
  });
}

export function getPaperPdf(req: Request, res: Response): void {
  const sessionId = getSessionId(req);
  if (!sessionId) {
    res.status(404).json({ error: "No active session" });
    return;
  }
  const paper = getSession(sessionId);
  if (!paper) {
    res.status(404).json({ error: "Session expired" });
    return;
  }

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${paper.arxivId}.pdf"`);
  res.send(paper.pdfBuffer);
}

export async function embedChunks(req: Request, res: Response): Promise<void> {
  const sessionId = getSessionId(req);
  if (!sessionId) {
    res.status(404).json({ error: "No active session" });
    return;
  }
  const paper = getSession(sessionId);
  if (!paper) {
    res.status(404).json({ error: "Session expired" });
    return;
  }

  if (paper.chunks.some((c: { embedding?: number[] }) => c.embedding?.length)) {
    res.json({ embedded: paper.chunks.length });
    return;
  }

  try {
    const provider = getProvider();
    const batchSize = 16;
    const chunks = [...paper.chunks];

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      const embeddings = await provider.embed(batch.map((c) => c.content));
      batch.forEach((chunk, idx) => {
        chunk.embedding = embeddings[idx];
      });
    }

    updateSession(sessionId, { chunks });
    res.json({ embedded: chunks.length });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Embedding failed" });
  }
}

export async function streamInsight(req: Request, res: Response): Promise<void> {
  const sessionId = getSessionId(req);
  if (!sessionId) {
    res.status(404).json({ error: "No active session" });
    return;
  }
  const paper = getSession(sessionId);
  if (!paper) {
    res.status(404).json({ error: "Session expired" });
    return;
  }

  if (paper.insight?.markdown) {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.write(`data: ${JSON.stringify({ type: "delta", content: paper.insight.markdown })}\n\n`);
    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    res.end();
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const provider = getProvider();
    const locale = localeFromRequest(req.headers as Record<string, unknown>, { locale: paper.locale });
    updateSession(sessionId, { locale });

    const markdown = await generateInsightMarkdown(provider, locale, {
      title: paper.title,
      authors: paper.authors,
      abstract: paper.abstract,
      arxivId: paper.arxivId,
      publishedDate: paper.publishedDate,
      fullText: paper.fullText,
    });

    const chunkSize = 120;
    for (let i = 0; i < markdown.length; i += chunkSize) {
      const piece = markdown.slice(i, i + chunkSize);
      res.write(`data: ${JSON.stringify({ type: "delta", content: piece })}\n\n`);
    }

    updateSession(sessionId, { insight: { specVersion: "v1", markdown } });
    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    res.end();
  } catch (error) {
    res.write(
      `data: ${JSON.stringify({ type: "error", message: error instanceof Error ? error.message : "Insight failed" })}\n\n`,
    );
    res.end();
  }
}

export function resetPaper(req: Request, res: Response): void {
  const sessionId = getSessionId(req);
  if (sessionId) deleteSession(sessionId);
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
}

export function exportPaperNotes(req: Request, res: Response): void {
  const sessionId = getSessionId(req);
  if (!sessionId) {
    res.status(404).json({ error: "No active session" });
    return;
  }
  const paper = getSession(sessionId);
  if (!paper) {
    res.status(404).json({ error: "Session expired" });
    return;
  }

  const body = (req.body ?? {}) as {
    insight?: string;
    chatMessages?: Array<{ role: "user" | "assistant"; content: string }>;
  };

  const locale = localeFromRequest(req.headers as Record<string, unknown>, { locale: paper.locale });
  const insightMarkdown = body.insight?.trim() || paper.insight?.markdown || null;
  const chatMessages =
    body.chatMessages?.filter((m) => m.role === "user" || m.role === "assistant") ?? paper.chatMessages;

  if (!hasExportableContent(insightMarkdown, chatMessages)) {
    res.status(400).json({
      error: locale === "en" ? "Nothing to export — generate SPEC insight or chat first" : "暂无可导出内容，请先生成 SPEC 洞察或进行对话",
    });
    return;
  }

  const markdown = composePaperNotes({
    paper,
    locale,
    insightMarkdown,
    chatMessages,
  });
  const filename = exportFilename(paper.arxivId);

  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(markdown);
}
