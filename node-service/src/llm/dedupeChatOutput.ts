/** 去除对话回复中常见的累计重复、镜像重复与重复 Markdown 小节 */
export function dedupeChatOutput(text: string): string {
  let s = text.trim();
  if (s.length < 40) return s;

  s = dedupeMirrorHalf(s);
  s = dedupeRepeatedPrefix(s);
  s = dedupeMarkdownHeadings(s);
  s = dedupeConsecutiveLines(s);
  return s.trim();
}

function dedupeMirrorHalf(text: string): string {
  const len = text.length;
  for (let split = Math.floor(len / 2); split >= Math.floor(len * 0.4); split -= 1) {
    if (text.slice(0, split) === text.slice(split, split * 2)) {
      return text.slice(0, split);
    }
  }
  return text;
}

function dedupeRepeatedPrefix(text: string): string {
  const len = text.length;
  const probeLen = Math.min(72, Math.max(24, Math.floor(len / 6)));
  const probe = text.slice(0, probeLen);
  const searchFrom = Math.floor(len * 0.32);
  const searchTo = Math.floor(len * 0.68);
  const idx = text.indexOf(probe, searchFrom);
  if (idx >= searchFrom && idx <= searchTo) {
    return text.slice(0, idx);
  }
  return text;
}

function dedupeMarkdownHeadings(text: string): string {
  const parts = text.split(/(?=^#{2,3} )/m);
  if (parts.length <= 1) return text;

  const seen = new Set<string>();
  const kept: string[] = [];
  for (const part of parts) {
    const key = part.match(/^#{2,3} [^\n]*/)?.[0] ?? part.slice(0, 48);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(part);
  }
  return kept.join("");
}

function dedupeConsecutiveLines(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (prev !== undefined && prev.trim() === line.trim() && line.trim().length > 0) {
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}
