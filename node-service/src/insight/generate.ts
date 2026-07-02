import type { AppLocale } from "../i18n/locale.js";
import type { ChatMessage } from "../types.js";
import type { LLMProvider } from "../llm/provider.js";
import {
  buildInsightSystemPrompt,
  buildInsightUserPrompt,
  buildInsightUserPromptAbstractOnly,
} from "../insight/spec-v1.js";

function mergeSystemIntoUser(messages: ChatMessage[]): ChatMessage[] {
  const system = messages.find((m) => m.role === "system")?.content ?? "";
  const rest = messages.filter((m) => m.role !== "system");
  if (!system) return rest;
  const firstUserIdx = rest.findIndex((m) => m.role === "user");
  if (firstUserIdx === -1) {
    return [{ role: "user", content: system }];
  }
  const merged = [...rest];
  merged[firstUserIdx] = {
    role: "user",
    content: `${system}\n\n${merged[firstUserIdx].content}`,
  };
  return merged;
}

export async function generateInsightMarkdown(
  provider: LLMProvider,
  locale: AppLocale,
  input: {
    title: string;
    authors: string[];
    abstract: string;
    arxivId: string;
    publishedDate: string | null;
    fullText: string;
  },
): Promise<string> {
  const system = buildInsightSystemPrompt(locale);
  const attempts: Array<{ label: string; messages: ChatMessage[] }> = [
    {
      label: "full+system",
      messages: [
        { role: "system", content: system },
        { role: "user", content: buildInsightUserPrompt(locale, input) },
      ],
    },
    {
      label: "full merged",
      messages: mergeSystemIntoUser([
        { role: "system", content: system },
        { role: "user", content: buildInsightUserPrompt(locale, input) },
      ]),
    },
    {
      label: "abstract only",
      messages: mergeSystemIntoUser([
        { role: "system", content: system },
        {
          role: "user",
          content: buildInsightUserPromptAbstractOnly(locale, input),
        },
      ]),
    },
  ];

  const errors: string[] = [];
  for (const attempt of attempts) {
    try {
      const markdown = await provider.chatComplete(attempt.messages);
      if (markdown.trim()) return markdown;
      errors.push(`${attempt.label}: empty content`);
    } catch (error) {
      errors.push(`${attempt.label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (locale === "en") {
    throw new Error(
      `Insight generation failed (tried ${attempts.length} strategies).\n${errors.join("\n")}\n` +
        "Tips: 1) Use a non-reasoning chat model; 2) Verify OPENAI_BASE_URL points to Chat endpoint; 3) Run connectivity test.",
    );
  }

  throw new Error(
    `洞察生成失败（已尝试 ${attempts.length} 种请求方式）。\n${errors.join("\n")}\n` +
      "建议：1) 换 glm-5；2) 确认 OPENAI_BASE_URL 指向 Chat 网关；3) 运行连通性测试。",
  );
}
