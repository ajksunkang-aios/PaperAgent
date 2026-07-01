export type AppLocale = "zh" | "en";

export function parseLocale(value: unknown): AppLocale {
  if (value === "en" || value === "en-US" || value === "en-GB") return "en";
  return "zh";
}

export function localeFromRequest(headers: Record<string, unknown>, body?: { locale?: unknown }): AppLocale {
  const header = headers["x-locale"] ?? headers["X-Locale"];
  if (header) return parseLocale(header);
  if (body?.locale) return parseLocale(body.locale);
  return "zh";
}
