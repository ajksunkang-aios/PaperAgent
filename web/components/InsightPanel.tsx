"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useLocale } from "@/lib/i18n/LocaleProvider";

interface InsightPanelProps {
  markdown: string;
  loading: boolean;
  error?: string | null;
  onGenerate: () => void;
  canGenerate: boolean;
}

export function InsightPanel({ markdown, loading, error, onGenerate, canGenerate }: InsightPanelProps) {
  const { t } = useLocale();

  return (
    <div className="flex h-full flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div>
          <div className="font-medium">{t.insight.title}</div>
          <div className="text-xs text-[var(--muted)]">{t.insight.spec}</div>
        </div>
        <button
          type="button"
          disabled={!canGenerate || loading}
          onClick={onGenerate}
          className="rounded-lg bg-[var(--accent-soft)] px-3 py-1.5 text-sm text-[#dbeafe] disabled:opacity-50"
        >
          {loading ? t.insight.generating : markdown ? t.insight.regenerating : t.insight.generate}
        </button>
      </div>

      <div className="prose max-w-none flex-1 overflow-auto p-4">
        {loading ? <div className="text-sm text-[var(--muted)]">{t.insight.loadingHint}</div> : null}
        {error ? <div className="mb-3 text-sm text-red-300">{error}</div> : null}
        {markdown ? (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
        ) : (
          <div className="text-[var(--muted)]">
            {canGenerate ? t.insight.empty : t.insight.needPaper}
          </div>
        )}
      </div>
    </div>
  );
}
