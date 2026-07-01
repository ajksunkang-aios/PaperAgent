"use client";

import { useLocale } from "@/lib/i18n/LocaleProvider";
import type { Locale } from "@/lib/i18n/messages";

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useLocale();

  function select(next: Locale) {
    setLocale(next);
  }

  return (
    <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[#11151d] p-1 text-sm">
      {(["zh", "en"] as Locale[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => select(code)}
          className={`rounded-md px-3 py-1.5 transition-colors ${
            locale === code
              ? "bg-[var(--accent-soft)] text-[#dbeafe]"
              : "text-[var(--muted)] hover:text-[var(--text)]"
          }`}
        >
          {t.lang[code]}
        </button>
      ))}
    </div>
  );
}
