"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useLocale } from "@/lib/i18n/LocaleProvider";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatPanelProps {
  messages: ChatMessage[];
  loading: boolean;
  canChat: boolean;
  onSend: (message: string) => void;
}

export function ChatPanel({ messages, loading, canChat, onSend }: ChatPanelProps) {
  const { t } = useLocale();
  const [input, setInput] = useState("");

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading || !canChat) return;
    setInput("");
    onSend(text);
  }

  return (
    <div className="flex h-full flex-col rounded-xl border border-[var(--border)] bg-[var(--panel)]">
      <div className="border-b border-[var(--border)] px-4 py-3">
        <div className="font-medium">{t.chat.title}</div>
        <div className="text-xs text-[var(--muted)]">{t.chat.subtitle}</div>
      </div>

      <div className="flex-1 space-y-3 overflow-auto p-4">
        {messages.length === 0 ? (
          <div className="text-sm text-[var(--muted)]">
            {canChat ? t.chat.hint : t.chat.needPaper}
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={`${msg.role}-${idx}`}
              className={`rounded-lg px-3 py-2 text-sm ${
                msg.role === "user" ? "ml-8 bg-[#243041] text-[#dbeafe]" : "mr-8 bg-[#1d212b]"
              }`}
            >
              <div className="mb-1 text-xs uppercase tracking-wide text-[var(--muted)]">
                {msg.role === "user" ? t.chat.you : t.chat.paper}
              </div>
              {msg.role === "assistant" ? (
                <div className="prose max-w-none text-sm">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content || " "}</ReactMarkdown>
                </div>
              ) : (
                <div className="whitespace-pre-wrap">{msg.content}</div>
              )}
            </div>
          ))
        )}
        {loading ? <div className="text-sm text-[var(--muted)]">{t.chat.thinking}</div> : null}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-[var(--border)] p-3">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={canChat ? t.chat.placeholder : t.chat.placeholderDisabled}
            disabled={!canChat || loading}
            className="flex-1 rounded-lg border border-[var(--border)] bg-[#11151d] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={!canChat || loading || !input.trim()}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[#0f172a] disabled:opacity-50"
          >
            {t.chat.send}
          </button>
        </div>
      </form>
    </div>
  );
}
