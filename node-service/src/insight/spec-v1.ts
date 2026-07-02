import type { AppLocale } from "../i18n/locale.js";

export const SPEC_VERSION = "v1" as const;

const SPEC_TEMPLATE_ZH = `# {title}

> **一句话核心**：{one_liner}

## 元信息
- **arXiv ID**: {arxiv_id}
- **作者**: {authors}
- **发布日期**: {published_date}

## 1. 问题与动机
- **要解决什么问题**：
- **现有方法的局限**：

## 2. 核心观点（最重要）
- **核心假设/洞察**：
- **关键创新点**（最多 3 条）：
  1.
  2.
  3.

## 3. 方法概要
- **整体思路**：
- **关键组件/算法**：
- **与 baseline 的本质区别**：

## 4. 实验与结论
- **主要结果**：
- **是否支撑核心观点**：✅ / ⚠️ / ❌
- **值得注意的数字/图表**：

## 5. 局限与开放问题
-

## 6. 对系统方向的启发

> 仅在与论文相关时填写；无关方向写「不适用」。

### AgentOS / AIOS
- **可复用的思想**：
- **可跟进的方向**：

### Linux 内核
- **可复用的思想**：
- **可跟进的方向**：

### 鸿蒙内核
- **可复用的思想**：
- **可跟进的方向**：

### 安全 OS
- **可复用的思想**：
- **可跟进的方向**：

## 7. 术语速查
| 术语 | 含义 |
|------|------|
| | |
`;

const SPEC_TEMPLATE_EN = `# {title}

> **One-liner**: {one_liner}

## Meta
- **arXiv ID**: {arxiv_id}
- **Authors**: {authors}
- **Published**: {published_date}

## 1. Problem & Motivation
- **Problem addressed**:
- **Limitations of prior work**:

## 2. Core Insights (Most Important)
- **Core hypothesis / insight**:
- **Key innovations** (up to 3):
  1.
  2.
  3.

## 3. Method Overview
- **Overall approach**:
- **Key components / algorithms**:
- **Essential difference from baselines**:

## 4. Experiments & Conclusions
- **Main results**:
- **Supports core insight?**: ✅ / ⚠️ / ❌
- **Notable numbers / figures**:

## 5. Limitations & Open Questions
-

## 6. Takeaways for System Directions

> Fill only when relevant to the paper; write "N/A" for unrelated directions.

### AgentOS / AIOS
- **Reusable ideas**:
- **Follow-up directions**:

### Linux kernel
- **Reusable ideas**:
- **Follow-up directions**:

### HarmonyOS kernel
- **Reusable ideas**:
- **Follow-up directions**:

### Security OS
- **Reusable ideas**:
- **Follow-up directions**:

## 7. Glossary
| Term | Meaning |
|------|---------|
| | |
`;

function specTemplate(locale: AppLocale): string {
  return locale === "en" ? SPEC_TEMPLATE_EN : SPEC_TEMPLATE_ZH;
}

export function buildInsightSystemPrompt(locale: AppLocale): string {
  if (locale === "en") {
    return `You are an expert paper reader. Output insight strictly in PaperInsightSpec v1 Markdown format.

Requirements:
1. Focus on "Core Insights" — be precise and deep.
2. Section 6 must evaluate AgentOS/AIOS, Linux kernel, HarmonyOS kernel, and Security OS separately; mark unrelated directions as "N/A".
3. Every claim must be grounded in the paper; mark uncertain items as "Not explicitly stated in the paper".
4. In Meta, use the provided arXiv published date only; do not use today's date or a read date.
5. Output Markdown only, no extra commentary.
6. Write entirely in English.
7. Follow this structure (fill in content, keep heading levels):

${SPEC_TEMPLATE_EN}`;
  }

  return `你是论文阅读专家。请严格按照 PaperInsightSpec v1 输出 Markdown 洞察。

要求：
1. 「核心观点」章节是重点，必须精准、有深度。
2. 第 6 节须分别从 AgentOS/AIOS、Linux 内核、鸿蒙内核、安全 OS 四个方向评估；与论文无关的方向标注「不适用」。
3. 所有结论必须能在原文中找到依据；无法确认的内容标注「文中未明确说明」。
4. 「元信息」中的发布日期须使用提供的 arXiv 发布日期，禁止使用今天日期或阅读日期。
5. 只输出 Markdown，不要额外解释。
6. 全文使用中文撰写。
7. 遵循以下结构模板（填充内容，保留标题层级）：

${SPEC_TEMPLATE_ZH}`;
}

export function buildInsightUserPrompt(
  locale: AppLocale,
  input: {
    title: string;
    authors: string[];
    abstract: string;
    arxivId: string;
    publishedDate: string | null;
    fullText: string;
  },
): string {
  const truncated = input.fullText.slice(0, 12_000);
  const publishedEn = input.publishedDate ?? "Unknown";
  const publishedZh = input.publishedDate ?? "未知";
  if (locale === "en") {
    return `Analyze the paper below and generate a SPEC insight.

Title: ${input.title}
Authors: ${input.authors.join(", ")}
arXiv ID: ${input.arxivId}
Published date (arXiv): ${publishedEn}
Abstract:
${input.abstract}

Body (excerpt):
${truncated}`;
  }

  return `请分析以下论文并生成 SPEC 洞察。

标题: ${input.title}
作者: ${input.authors.join(", ")}
arXiv ID: ${input.arxivId}
发布日期（arXiv）: ${publishedZh}
摘要:
${input.abstract}

正文（节选）:
${truncated}`;
}

export function buildInsightUserPromptAbstractOnly(
  locale: AppLocale,
  input: {
    title: string;
    authors: string[];
    abstract: string;
    arxivId: string;
    publishedDate: string | null;
  },
): string {
  const publishedEn = input.publishedDate ?? "Unknown";
  const publishedZh = input.publishedDate ?? "未知";
  if (locale === "en") {
    return `Generate a SPEC insight mainly from the abstract (full body unavailable).

Title: ${input.title}
Authors: ${input.authors.join(", ")}
arXiv ID: ${input.arxivId}
Published date (arXiv): ${publishedEn}
Abstract:
${input.abstract}`;
  }

  return `请主要基于摘要生成 SPEC 洞察（正文未提供或不可用）。

标题: ${input.title}
作者: ${input.authors.join(", ")}
arXiv ID: ${input.arxivId}
发布日期（arXiv）: ${publishedZh}
摘要:
${input.abstract}`;
}

export function buildChatSystemPrompt(insightMarkdown: string | null, locale: AppLocale): string {
  const formatEn = `Output format (Markdown):
- Answer directly. No preamble like "Based on the excerpts...".
- Use ### for each sub-question or topic.
- Label evidence: **In paper** or **Inference** on its own line under each heading.
- Use bullet lists; cite excerpt tags like [2#19] when helpful.
- Do not repeat words, do not insert spaces inside bold markers.
- Do not repeat words or phrases.
- Answer each sub-question exactly once; never repeat the same paragraph, sentence, or heading.
- Keep output concise and readable.`;

  const formatZh = `输出格式（Markdown）：
- 直接回答，不要开场白（禁止「基于提供的论文片段…为您解答如下」等套话）。
- 每个子问题用 ### 小标题。
- 每条结论下单独一行标注：**文中明确** 或 **推断**。
- 用简洁 bullet 列表；可引用片段编号如 [2#19]。
- 禁止重复字词；加粗标记内不要插空格（用 **查准率** 而非 ** 查 准 率 **）。
- 禁止重复字词或重复短语（如「基于基于」「Auto AutoMemMem」）。
- 每个问题只回答一次，禁止重复相同段落、句子或标题。
- 保持条理清晰、易读。`;

  if (locale === "en") {
    return `You are the reading assistant for "If Papers Could Talk". Answer only from the provided excerpts and SPEC insight.

Rules:
1. Distinguish "In paper" vs "Inference"; label clearly under each section.
2. Be concise and accurate; cite excerpt tags when helpful.
3. If the question is out of scope, say so clearly.
4. Always respond in English.

${formatEn}

${insightMarkdown ? `Generated SPEC insight:\n${insightMarkdown}` : "No SPEC insight yet — rely mainly on retrieved excerpts."}`;
  }

  return `你是「如果论文能说话」的论文阅读助手。请仅基于提供的论文片段与 SPEC 洞察回答用户问题。

规则：
1. 区分「文中明确」与「推断」，并在各小节下清晰标注。
2. 回答简洁、准确，必要时引用片段编号。
3. 若问题超出论文范围，请明确说明。
4. 请用中文回答。

${formatZh}

${insightMarkdown ? `已生成的 SPEC 洞察：\n${insightMarkdown}` : "尚未生成 SPEC 洞察，请主要依据检索到的论文片段回答。"}`;
}

export function buildChatUserContext(locale: AppLocale, context: string, message: string): string {
  if (locale === "en") {
    return `Relevant paper excerpts:\n\n${context}\n\nUser question: ${message}`;
  }
  return `以下是与问题相关的论文片段：\n\n${context}\n\n用户问题：${message}`;
}

export { specTemplate };
