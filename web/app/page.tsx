"use client";

import { useState } from "react";
import { ChatPanel } from "@/components/ChatPanel";
import { InsightPanel } from "@/components/InsightPanel";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LlmSettingsPanel } from "@/components/LlmSettingsPanel";
import { PdfViewer } from "@/components/PdfViewer";
import { useLocale } from "@/lib/i18n/LocaleProvider";
import { consumeSse, downloadPaperNotes, loadPaper, resetPaper, type PaperMeta } from "@/lib/api";

export default function HomePage() {
  const { locale, t } = useLocale();
  const [url, setUrl] = useState("https://arxiv.org/abs/1706.03762");
  const [paper, setPaper] = useState<PaperMeta | null>(null);
  const [loadingPaper, setLoadingPaper] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [insight, setInsight] = useState("");
  const [insightLoading, setInsightLoading] = useState(false);
  const [insightError, setInsightError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const canExport =
    Boolean(insight.trim()) || chatMessages.some((m) => m.content.trim());

  async function handleLoad() {
    setLoadingPaper(true);
    setError(null);
    setInsight("");
    setInsightError(null);
    setChatMessages([]);
    setPdfPage(1);
    setExportMessage(null);

    try {
      const meta = await loadPaper(url, locale);
      setPaper(meta);
    } catch (err) {
      setPaper(null);
      setError(err instanceof Error ? err.message : t.paper.loadFailed);
    } finally {
      setLoadingPaper(false);
    }
  }

  async function handleReset() {
    await resetPaper();
    setPaper(null);
    setInsight("");
    setInsightError(null);
    setChatMessages([]);
    setPdfPage(1);
    setError(null);
    setExportMessage(null);
  }

  async function handleGenerateInsight() {
    if (!paper) return;
    setInsightLoading(true);
    setInsight("");
    setInsightError(null);
    setError(null);

    try {
      await consumeSse("/api/paper/insight", {
        onDelta: (delta) => setInsight((prev) => prev + delta),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : t.insight.failed;
      setInsightError(message);
      setError(message);
    } finally {
      setInsightLoading(false);
    }
  }

  async function handleExportNotes() {
    if (!paper || !canExport) return;
    setExportLoading(true);
    setExportMessage(null);
    setError(null);

    try {
      const filename = await downloadPaperNotes({
        insight: insight.trim() || undefined,
        chatMessages: chatMessages.filter((m) => m.content.trim()),
      });
      setExportMessage(`${t.export.saved} (${filename})`);
    } catch (err) {
      const message = err instanceof Error ? err.message : t.export.failed;
      setError(message);
    } finally {
      setExportLoading(false);
    }
  }

  async function handleSendChat(message: string) {
    if (!paper) return;
    setChatLoading(true);
    setError(null);
    setChatMessages((prev) => [
      ...prev,
      { role: "user", content: message },
      { role: "assistant", content: "" },
    ]);

    try {
      await consumeSse("/api/paper/chat", {
        method: "POST",
        body: { message },
        onComplete: (content) => {
          setChatMessages((prev) => {
            const next = [...prev];
            const lastIdx = next.length - 1;
            if (next[lastIdx]?.role === "assistant") {
              next[lastIdx] = { role: "assistant", content };
            }
            return next;
          });
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.chat.failed);
      setChatMessages((prev) => prev.slice(0, -2));
    } finally {
      setChatLoading(false);
    }
  }

  return (
    <main className="min-h-screen px-4 py-6 md:px-8">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="text-sm uppercase tracking-[0.2em] text-[var(--muted)]">{t.header.tagline}</div>
            <h1 className="text-3xl font-semibold md:text-4xl">{t.header.title}</h1>
            <p className="max-w-3xl text-[var(--muted)]">{t.header.subtitle}</p>
          </div>
          <LanguageSwitcher />
        </header>

        <LlmSettingsPanel />

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 md:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <label className="flex-1 space-y-2">
              <span className="text-sm text-[var(--muted)]">{t.paper.urlLabel}</span>
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={t.paper.urlPlaceholder}
                className="w-full rounded-xl border border-[var(--border)] bg-[#11151d] px-4 py-3 outline-none focus:border-[var(--accent)]"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleLoad}
                disabled={loadingPaper}
                className="rounded-xl bg-[var(--accent)] px-5 py-3 font-medium text-[#0f172a] disabled:opacity-50"
              >
                {loadingPaper ? t.paper.loading : t.paper.load}
              </button>
              <button
                type="button"
                onClick={handleExportNotes}
                disabled={!paper || !canExport || exportLoading || insightLoading || chatLoading}
                title={!canExport ? t.export.nothing : undefined}
                className="rounded-xl border border-[var(--accent)] px-5 py-3 text-[#dbeafe] hover:bg-[var(--accent-soft)] disabled:opacity-50"
              >
                {exportLoading ? t.export.saving : t.export.save}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-xl border border-[var(--border)] px-5 py-3 text-[var(--muted)] hover:bg-[#222733]"
              >
                {t.paper.newPaper}
              </button>
            </div>
          </div>

          {paper ? (
            <div className="mt-4 rounded-xl border border-[var(--border)] bg-[#11151d] p-4">
              <div className="font-medium">{paper.title}</div>
              <div className="mt-1 text-sm text-[var(--muted)]">
                {paper.authors.slice(0, 5).join(", ")}
                {paper.authors.length > 5 ? t.paper.authorsEtc : ""} · {paper.arxivId} · {paper.pageCount}{" "}
                {t.paper.pages} · {paper.protocol}
              </div>
            </div>
          ) : null}

          {exportMessage ? <div className="mt-3 text-sm text-emerald-300">{exportMessage}</div> : null}
          {error ? <div className="mt-3 text-sm text-red-300">{error}</div> : null}
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <PdfViewer
            ready={Boolean(paper)}
            pageCount={paper?.pageCount ?? 0}
            syncPage={pdfPage}
            onPageChange={setPdfPage}
          />

          <div className="grid min-h-[640px] gap-4">
            <InsightPanel
              markdown={insight}
              loading={insightLoading}
              error={insightError}
              onGenerate={handleGenerateInsight}
              canGenerate={Boolean(paper)}
            />
            <ChatPanel
              messages={chatMessages}
              loading={chatLoading}
              canChat={Boolean(paper)}
              onSend={handleSendChat}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
