import type { TextChunk } from "../types.js";

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function retrieveTopChunks(
  chunks: TextChunk[],
  queryEmbedding: number[],
  topK = 6,
): TextChunk[] {
  return chunks
    .filter((c) => c.embedding && c.embedding.length > 0)
    .map((chunk) => ({
      chunk,
      score: cosineSimilarity(chunk.embedding!, queryEmbedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((item) => item.chunk);
}

export function formatChunksForPrompt(chunks: TextChunk[]): string {
  return chunks
    .map((c) => `[${c.section ?? "section unknown"} #${c.index}]\n${c.content}`)
    .join("\n\n---\n\n");
}
