import type { PaperState } from "../types.js";

const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MS ?? 86_400_000);
const sessions = new Map<string, PaperState>();

export function createSession(id: string, state: Omit<PaperState, "createdAt">): PaperState {
  const paper: PaperState = { ...state, createdAt: Date.now() };
  sessions.set(id, paper);
  return paper;
}

export function getSession(id: string): PaperState | undefined {
  const paper = sessions.get(id);
  if (!paper) return undefined;
  if (Date.now() - paper.createdAt > SESSION_TTL_MS) {
    sessions.delete(id);
    return undefined;
  }
  return paper;
}

export function updateSession(id: string, patch: Partial<PaperState>): PaperState | undefined {
  const paper = getSession(id);
  if (!paper) return undefined;
  Object.assign(paper, patch);
  sessions.set(id, paper);
  return paper;
}

export function deleteSession(id: string): void {
  sessions.delete(id);
}

setInterval(() => {
  const now = Date.now();
  for (const [id, paper] of sessions) {
    if (now - paper.createdAt > SESSION_TTL_MS) sessions.delete(id);
  }
}, 60_000).unref();
