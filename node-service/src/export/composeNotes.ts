import type { AppLocale } from "../i18n/locale.js";
import { SPEC_VERSION } from "../insight/spec-v1.js";
import type { PaperState } from "../types.js";

export interface ComposeNotesInput {
  paper: Pick<PaperState, "arxivId" | "title" | "authors" | "abstract" | "publishedDate">;
  locale: AppLocale;
  insightMarkdown: string | null;
  chatMessages: Array<{ role: "user" | "assistant"; content: string }>;
  savedAt?: Date;
}

function formatDate(locale: AppLocale, date: Date): string {
  return date.toLocaleString(locale === "zh" ? "zh-CN" : "en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function exportFilename(arxivId: string, date = new Date()): string {
  const day = date.toISOString().slice(0, 10);
  const safeId = arxivId.replace(/[^\w.-]+/g, "_");
  return `${safeId}-notes-${day}.md`;
}

export function composePaperNotes(input: ComposeNotesInput): string {
  const { paper, locale, insightMarkdown, chatMessages, savedAt = new Date() } = input;
  const lines: string[] = [];

  if (locale === "en") {
    lines.push(`# ${paper.title}`, "");
    lines.push("## Paper meta");
    lines.push(`- **arXiv ID**: ${paper.arxivId}`);
    lines.push(`- **Authors**: ${paper.authors.join(", ")}`);
    lines.push(`- **Published**: ${paper.publishedDate ?? "Unknown"}`);
    lines.push(`- **Exported**: ${formatDate(locale, savedAt)}`);
    lines.push(`- **Source**: If Papers Could Talk`);
    lines.push("");
    lines.push("## Abstract");
    lines.push("");
    lines.push(paper.abstract.trim() || "_No abstract._");
    lines.push("");
    lines.push("---");
    lines.push("");
    lines.push(`## SPEC Insight (PaperInsightSpec ${SPEC_VERSION})`);
    lines.push("");
    if (insightMarkdown?.trim()) {
      lines.push(insightMarkdown.trim());
    } else {
      lines.push("_No SPEC insight generated._");
    }
    lines.push("");
    lines.push("---");
    lines.push("");
    lines.push("## Chat with paper");
    lines.push("");
    if (chatMessages.length === 0) {
      lines.push("_No chat messages._");
    } else {
      for (const msg of chatMessages) {
        const heading = msg.role === "user" ? "### You" : "### Paper";
        lines.push(heading, "");
        lines.push(msg.content.trim(), "");
      }
    }
    return lines.join("\n");
  }

  lines.push(`# ${paper.title}`, "");
  lines.push("## 论文元信息");
  lines.push(`- **arXiv ID**：${paper.arxivId}`);
  lines.push(`- **作者**：${paper.authors.join("、")}`);
  lines.push(`- **发布日期**：${paper.publishedDate ?? "未知"}`);
  lines.push(`- **导出时间**：${formatDate(locale, savedAt)}`);
  lines.push(`- **来源**：如果论文能说话`);
  lines.push("");
  lines.push("## 摘要");
  lines.push("");
  lines.push(paper.abstract.trim() || "_（无摘要）_");
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push(`## SPEC 洞察（PaperInsightSpec ${SPEC_VERSION}）`);
  lines.push("");
  if (insightMarkdown?.trim()) {
    lines.push(insightMarkdown.trim());
  } else {
    lines.push("_（尚未生成 SPEC 洞察）_");
  }
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## 与论文对话");
  lines.push("");
  if (chatMessages.length === 0) {
    lines.push("_（暂无对话记录）_");
  } else {
    for (const msg of chatMessages) {
      const heading = msg.role === "user" ? "### 你" : "### 论文";
      lines.push(heading, "");
      lines.push(msg.content.trim(), "");
    }
  }
  return lines.join("\n");
}

export function hasExportableContent(
  insightMarkdown: string | null,
  chatMessages: Array<{ role: "user" | "assistant"; content: string }>,
): boolean {
  return Boolean(insightMarkdown?.trim()) || chatMessages.some((m) => m.content.trim());
}
