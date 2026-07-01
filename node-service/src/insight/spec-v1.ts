import type { AppLocale } from "../i18n/locale.js";

export const SPEC_VERSION = "v1" as const;

const SPEC_TEMPLATE_ZH = `# {title}

> **一句话核心**：{one_liner}

## 元信息
- **arXiv ID**: {arxiv_id}
- **作者**: {authors}
- **阅读日期**: {date}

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

## 6. 对我有什么启发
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
- **Read date**: {date}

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

## 6. Takeaways for Me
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
2. Every claim must be grounded in the paper; mark uncertain items as "Not explicitly stated in the paper".
3. Output Markdown only, no extra commentary.
4. Write entirely in English.
5. Follow this structure (fill in content, keep heading levels):

${SPEC_TEMPLATE_EN}`;
  }

  return `你是论文阅读专家。请严格按照 PaperInsightSpec v1 输出 Markdown 洞察。

要求：
1. 「核心观点」章节是重点，必须精准、有深度。
2. 所有结论必须能在原文中找到依据；无法确认的内容标注「文中未明确说明」。
3. 只输出 Markdown，不要额外解释。
4. 全文使用中文撰写。
5. 遵循以下结构模板（填充内容，保留标题层级）：

${SPEC_TEMPLATE_ZH}`;
}

export function buildInsightUserPrompt(
  locale: AppLocale,
  input: {
    title: string;
    authors: string[];
    abstract: string;
    arxivId: string;
    fullText: string;
  },
): string {
  const truncated = input.fullText.slice(0, 12_000);
  if (locale === "en") {
    return `Analyze the paper below and generate a SPEC insight.

Title: ${input.title}
Authors: ${input.authors.join(", ")}
arXiv ID: ${input.arxivId}
Abstract:
${input.abstract}

Body (excerpt):
${truncated}`;
  }

  return `请分析以下论文并生成 SPEC 洞察。

标题: ${input.title}
作者: ${input.authors.join(", ")}
arXiv ID: ${input.arxivId}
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
  },
): string {
  if (locale === "en") {
    return `Generate a SPEC insight mainly from the abstract (full body unavailable).

Title: ${input.title}
Authors: ${input.authors.join(", ")}
arXiv ID: ${input.arxivId}
Abstract:
${input.abstract}`;
  }

  return `请主要基于摘要生成 SPEC 洞察（正文未提供或不可用）。

标题: ${input.title}
作者: ${input.authors.join(", ")}
arXiv ID: ${input.arxivId}
摘要:
${input.abstract}`;
}

export function buildChatSystemPrompt(insightMarkdown: string | null, locale: AppLocale): string {
  if (locale === "en") {
    return `You are the reading assistant for "If Papers Could Talk". Answer only from the provided excerpts and SPEC insight.

Rules:
1. Distinguish "explicit in paper" vs "inference"; label inferences clearly.
2. Be concise and accurate; cite section names when helpful.
3. If the question is out of scope, say so clearly.
4. Always respond in English.

${insightMarkdown ? `Generated SPEC insight:\n${insightMarkdown}` : "No SPEC insight yet — rely mainly on retrieved excerpts."}`;
  }

  return `你是「如果论文能说话」的论文阅读助手。请仅基于提供的论文片段与 SPEC 洞察回答用户问题。

规则：
1. 区分「文中明确」与「推断」，推断需标注。
2. 回答简洁、准确，必要时引用 section 名称。
3. 若问题超出论文范围，请明确说明。
4. 请用中文回答。

${insightMarkdown ? `已生成的 SPEC 洞察：\n${insightMarkdown}` : "尚未生成 SPEC 洞察，请主要依据检索到的论文片段回答。"}`;
}

export function buildChatUserContext(locale: AppLocale, context: string, message: string): string {
  if (locale === "en") {
    return `Relevant paper excerpts:\n\n${context}\n\nUser question: ${message}`;
  }
  return `以下是与问题相关的论文片段：\n\n${context}\n\n用户问题：${message}`;
}

export { specTemplate };
