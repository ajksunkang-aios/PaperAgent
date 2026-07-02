import type { Request, Response } from "express";
import { buildChatSystemPrompt, buildChatUserContext } from "../insight/spec-v1.js";
import { localeFromRequest } from "../i18n/locale.js";
import { dedupeChatOutput } from "../llm/dedupeChatOutput.js";
import { getProvider } from "../llm/provider.js";
import { formatChunksForPrompt, retrieveTopChunks } from "../rag/retrieve.js";
import { getSession, updateSession } from "../session/store.js";
import type { PaperState } from "../types.js";
import { getSessionId } from "./paper.js";

export async function streamChat(req: Request, res: Response): Promise<void> {
  const sessionId = getSessionId(req);
  const { message } = req.body as { message?: string };

  if (!sessionId) {
    res.status(404).json({ error: "No active session" });
    return;
  }
  if (!message?.trim()) {
    res.status(400).json({ error: "message is required" });
    return;
  }

  const paper = getSession(sessionId);
  if (!paper) {
    res.status(404).json({ error: "Session expired" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const provider = getProvider();
    const locale = localeFromRequest(req.headers as Record<string, unknown>, { locale: paper.locale });
    updateSession(sessionId, { locale });

    if (!paper.chunks.some((c: PaperState["chunks"][number]) => c.embedding?.length)) {
      const batchSize = 16;
      for (let i = 0; i < paper.chunks.length; i += batchSize) {
        const batch = paper.chunks.slice(i, i + batchSize);
        const embeddings = await provider.embed(batch.map((c) => c.content));
        batch.forEach((chunk: PaperState["chunks"][number], idx: number) => {
          chunk.embedding = embeddings[idx];
        });
      }
      updateSession(sessionId, { chunks: paper.chunks });
    }

    const [queryEmbedding] = await provider.embed([message]);
    const retrieved = retrieveTopChunks(paper.chunks, queryEmbedding, 6);
    const context = formatChunksForPrompt(retrieved);

    const history = paper.chatMessages.slice(-6);
    const messages = [
      { role: "system" as const, content: buildChatSystemPrompt(paper.insight?.markdown ?? null, locale) },
      ...history.map((m: PaperState["chatMessages"][number]) => ({ role: m.role, content: m.content } as const)),
      {
        role: "user" as const,
        content: buildChatUserContext(locale, context, message),
      },
    ];

    const raw = await provider.chatComplete(messages);
    const answer = dedupeChatOutput(raw);
    if (!answer) {
      throw new Error(locale === "en" ? "Chat returned empty content" : "对话返回内容为空");
    }

    res.write(`data: ${JSON.stringify({ type: "complete", content: answer })}\n\n`);

    paper.chatMessages.push({ role: "user", content: message });
    paper.chatMessages.push({ role: "assistant", content: answer });
    updateSession(sessionId, { chatMessages: paper.chatMessages });

    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    res.end();
  } catch (error) {
    res.write(
      `data: ${JSON.stringify({ type: "error", message: error instanceof Error ? error.message : "Chat failed" })}\n\n`,
    );
    res.end();
  }
}
