"use client";

import { useEffect, useState } from "react";
import {
  fetchLlmConfig,
  saveLlmConfig,
  testLlmConnectivity,
  type ConnectivityProbe,
  type ConnectivityTestResult,
  type LlmProtocol,
} from "@/lib/api";
import { useLocale } from "@/lib/i18n/LocaleProvider";

interface LlmSettingsPanelProps {
  onSaved?: () => void;
}

export function LlmSettingsPanel({ onSaved }: LlmSettingsPanelProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [protocol, setProtocol] = useState<LlmProtocol>("openai");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [embeddingBaseUrl, setEmbeddingBaseUrl] = useState("");
  const [embeddingModel, setEmbeddingModel] = useState("");
  const [hasApiKey, setHasApiKey] = useState(false);
  const [apiKeyMasked, setApiKeyMasked] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectivityTestResult | null>(null);

  function currentConfigInput() {
    return {
      protocol,
      apiKey: apiKey.trim() || undefined,
      baseUrl,
      model,
      embeddingBaseUrl,
      embeddingModel,
    };
  }

  useEffect(() => {
    let cancelled = false;
    fetchLlmConfig()
      .then(({ config }) => {
        if (cancelled) return;
        setProtocol(config.protocol);
        setBaseUrl(config.baseUrl);
        setModel(config.model);
        setEmbeddingBaseUrl(config.embeddingBaseUrl);
        setEmbeddingModel(config.embeddingModel);
        setHasApiKey(config.hasApiKey);
        setApiKeyMasked(config.apiKeyMasked);
      })
      .catch(() => {
        // 折叠摘要加载失败时保持默认值，展开面板会再次尝试
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetchLlmConfig()
      .then(({ config }) => {
        setProtocol(config.protocol);
        setBaseUrl(config.baseUrl);
        setModel(config.model);
        setEmbeddingBaseUrl(config.embeddingBaseUrl);
        setEmbeddingModel(config.embeddingModel);
        setHasApiKey(config.hasApiKey);
        setApiKeyMasked(config.apiKeyMasked);
      })
      .catch((err) => setMessage(err instanceof Error ? err.message : t.settings.loadFailed))
      .finally(() => setLoading(false));
  }, [open, t.settings.loadFailed]);

  function applyPresetById(presetId: "openai" | "anthropic" | "zhipu") {
    fetchLlmConfig().then(({ allPresets, presets }) => {
      const preset = allPresets?.[presetId] ?? presets[presetId === "zhipu" ? "anthropic" : presetId];
      if (!preset) return;
      if (preset.protocol) setProtocol(preset.protocol);
      if (preset.baseUrl) setBaseUrl(preset.baseUrl);
      if (preset.model) setModel(preset.model);
      if (preset.embeddingBaseUrl) setEmbeddingBaseUrl(preset.embeddingBaseUrl);
      if (preset.embeddingModel) setEmbeddingModel(preset.embeddingModel);
    });
  }

  function applyPreset(next: LlmProtocol) {
    setProtocol(next);
    applyPresetById(next);
  }

  async function handleTest() {
    setTesting(true);
    setMessage(null);
    setTestResult(null);
    try {
      const result = await testLlmConnectivity(currentConfigInput());
      setTestResult(result);
      const allOk = result.chat.ok && result.embedding.ok;
      setMessage(allOk ? t.settings.testAllOk : t.settings.testPartial);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t.settings.testFailed);
    } finally {
      setTesting(false);
    }
  }

  function renderProbe(label: string, probe: ConnectivityProbe | undefined) {
    if (!probe) return null;
    return (
      <div
        className={`rounded-lg border px-3 py-2 text-sm ${
          probe.ok ? "border-emerald-700/50 bg-emerald-950/20" : "border-red-700/50 bg-red-950/20"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">{label}</span>
          <span className={probe.ok ? "text-emerald-300" : "text-red-300"}>
            {probe.ok ? t.settings.pass : t.settings.fail} · {probe.latencyMs}ms
          </span>
        </div>
        {probe.model ? <div className="mt-1 text-xs text-[var(--muted)]">model: {probe.model}</div> : null}
        {probe.endpoint ? (
          <div className="mt-1 break-all text-xs text-[var(--muted)]">endpoint: {probe.endpoint}</div>
        ) : null}
        {probe.preview ? (
          <div className="mt-1 text-xs">
            {t.settings.response}: {probe.preview}
          </div>
        ) : null}
        {probe.dimensions ? (
          <div className="mt-1 text-xs">
            {t.settings.dim}: {probe.dimensions}
          </div>
        ) : null}
        {probe.hint ? <div className="mt-1 text-xs text-amber-200/90">{probe.hint}</div> : null}
        {probe.error ? <div className="mt-1 text-xs text-red-300">{probe.error}</div> : null}
      </div>
    );
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    try {
      const result = await saveLlmConfig({
        protocol,
        apiKey: apiKey.trim() || undefined,
        baseUrl,
        model,
        embeddingBaseUrl,
        embeddingModel,
      });
      setHasApiKey(result.hasApiKey);
      setApiKeyMasked(result.apiKeyMasked);
      setApiKey("");
      setMessage(t.settings.saved);
      onSaved?.();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t.settings.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--panel)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <div>
          <div className="font-medium">{t.settings.title}</div>
          <div className="text-xs text-[var(--muted)]">
            {protocol.toUpperCase()} · {model || t.settings.notSet}
            {hasApiKey ? ` · ${apiKeyMasked}` : ` · ${t.settings.notConfigured}`}
            {embeddingModel ? ` · embed: ${embeddingModel}` : ""}
          </div>
        </div>
        <span className="text-[var(--muted)]">{open ? "▲" : "▼"}</span>
      </button>

      {open ? (
        <div className="space-y-4 border-t border-[var(--border)] p-4">
          {loading ? <div className="text-sm text-[var(--muted)]">{t.settings.loading}</div> : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyPreset("openai")}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                protocol === "openai" && !embeddingBaseUrl.includes("bigmodel.cn")
                  ? "bg-[var(--accent-soft)] text-[#dbeafe]"
                  : "border border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              {t.settings.openai}
            </button>
            <button
              type="button"
              onClick={() => applyPreset("anthropic")}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                protocol === "anthropic"
                  ? "bg-[var(--accent-soft)] text-[#dbeafe]"
                  : "border border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              {t.settings.anthropic}
            </button>
            <button
              type="button"
              onClick={() => applyPresetById("zhipu")}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                protocol === "anthropic" && baseUrl.includes("bigmodel.cn/api/anthropic")
                  ? "bg-[var(--accent-soft)] text-[#dbeafe]"
                  : "border border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              {t.settings.zhipu}
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-[var(--muted)]">{t.settings.protocol}</span>
              <select
                value={protocol}
                onChange={(e) => setProtocol(e.target.value as LlmProtocol)}
                className="w-full rounded-lg border border-[var(--border)] bg-[#11151d] px-3 py-2"
              >
                <option value="openai">openai</option>
                <option value="anthropic">anthropic</option>
              </select>
            </label>

            <label className="space-y-1 text-sm">
              <span className="text-[var(--muted)]">
                {t.settings.apiKey} {hasApiKey ? `(${t.settings.apiKeyCurrent} ${apiKeyMasked})` : ""}
              </span>
              <input
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={hasApiKey ? t.settings.apiKeyKeep : t.settings.apiKeyPlaceholder}
                className="w-full rounded-lg border border-[var(--border)] bg-[#11151d] px-3 py-2"
              />
            </label>

            <label className="space-y-1 text-sm md:col-span-2">
              <span className="text-[var(--muted)]">{t.settings.baseUrl}</span>
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[#11151d] px-3 py-2"
              />
            </label>

            <label className="space-y-1 text-sm">
              <span className="text-[var(--muted)]">{t.settings.model}</span>
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[#11151d] px-3 py-2"
              />
            </label>

            <label className="space-y-1 text-sm">
              <span className="text-[var(--muted)]">
                {t.settings.embeddingModel}
                {embeddingBaseUrl.includes("bigmodel.cn") ? t.settings.embeddingModelHint : ""}
              </span>
              <input
                value={embeddingModel}
                onChange={(e) => setEmbeddingModel(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[#11151d] px-3 py-2"
              />
            </label>

            <label className="space-y-1 text-sm md:col-span-2">
              <span className="text-[var(--muted)]">{t.settings.embeddingBaseUrl}</span>
              <input
                value={embeddingBaseUrl}
                onChange={(e) => setEmbeddingBaseUrl(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[#11151d] px-3 py-2"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[#0f172a] disabled:opacity-50"
            >
              {saving ? t.settings.saving : t.settings.save}
            </button>
            <button
              type="button"
              disabled={testing || saving}
              onClick={handleTest}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[#222733] disabled:opacity-50"
            >
              {testing ? t.settings.testing : t.settings.test}
            </button>
            {message ? <span className="text-sm text-[var(--muted)]">{message}</span> : null}
          </div>

          {testResult ? (
            <div className="grid gap-2 md:grid-cols-2">
              {renderProbe(t.settings.chatProbe, testResult.chat)}
              {renderProbe(t.settings.embedProbe, testResult.embedding)}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
