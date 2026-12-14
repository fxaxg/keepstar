import { Check, ChevronDown, Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n";
import {
  AI_PRESETS,
  fetchAvailableModels,
  getAiPreset,
  isCorsOrNetworkError,
  isLocalBaseUrl,
  matchAiPresetId,
  normalizeBaseUrl,
  type AiPreset,
} from "../lib/ai";
import type { AiConfig, AiPresetId, AiProviderProfile } from "../types";
import { ProviderIcon } from "./ProviderIcons";

const modelCache = new Map<string, string[]>();

export interface AiConfigFormProps {
  value: AiConfig;
  onChange: (next: AiConfig) => void;
  showThinkingToggle?: boolean;
  apiKeyLabel?: string;
}

function buildProfiles(
  prev: Partial<Record<AiPresetId, AiProviderProfile>> | undefined,
  id: AiPresetId,
  patch: AiProviderProfile
): Partial<Record<AiPresetId, AiProviderProfile>> {
  return {
    ...prev,
    [id]: {
      ...prev?.[id],
      ...patch,
    },
  };
}

export function AiConfigForm({
  value,
  onChange,
  showThinkingToggle = false,
  apiKeyLabel,
}: AiConfigFormProps) {
  const { t } = useI18n();
  const presetId: AiPresetId = matchAiPresetId(value);
  const activePreset = getAiPreset(presetId);

  const [showKey, setShowKey] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<string[] | null>(null);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);

  const comboRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const effectiveBaseUrl = activePreset.requiresBaseUrl
    ? normalizeBaseUrl(value.baseUrl)
    : activePreset.baseUrl;

  const checkCanFetch = useCallback((baseUrl: string, apiKey: string) => {
    if (!/^https?:\/\/.+/i.test(baseUrl)) return false;
    if (isLocalBaseUrl(baseUrl)) return true;
    return apiKey.trim().length > 0;
  }, []);

  const canFetchModels = useMemo(
    () => checkCanFetch(effectiveBaseUrl, value.apiKey),
    [checkCanFetch, effectiveBaseUrl, value.apiKey]
  );

  const cacheKey = `${presetId}|${effectiveBaseUrl}|${value.apiKey.trim()}`;

  const runFetchModels = useCallback(
    async (
      force: boolean,
      override?: { baseUrl?: string; apiKey?: string }
    ) => {
      const targetBaseUrl = normalizeBaseUrl(override?.baseUrl ?? effectiveBaseUrl);
      const targetApiKey = (override?.apiKey ?? value.apiKey).trim();
      if (!checkCanFetch(targetBaseUrl, targetApiKey)) return;

      const targetCacheKey = `${presetId}|${targetBaseUrl}|${targetApiKey}`;
      if (!force && modelCache.has(targetCacheKey)) {
        const cached = modelCache.get(targetCacheKey)!;
        setFetchedModels(cached);
        setFetchError(null);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setFetchingModels(true);
      setFetchError(null);
      try {
        const list = await fetchAvailableModels(
          {
            presetId,
            provider: activePreset.provider,
            baseUrl: targetBaseUrl,
            apiKey: targetApiKey,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        modelCache.set(targetCacheKey, list);
        setFetchedModels(list);
        if (list.length > 0 && !latestValueRef.current.model.trim()) {
          const cur = latestValueRef.current;
          onChange({
            ...cur,
            model: list[0],
            profiles: buildProfiles(cur.profiles, presetId, { model: list[0] }),
          });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setFetchedModels(null);
        setFetchError(isCorsOrNetworkError(err) ? "CORS" : (err instanceof Error ? err.message : String(err)));
      } finally {
        if (!controller.signal.aborted) {
          setFetchingModels(false);
        }
      }
    },
    [activePreset.provider, checkCanFetch, effectiveBaseUrl, onChange, presetId, value.apiKey]
  );

  // 切换提供商或变更凭证时：仅从缓存恢复已有结果，不打断输入过程主动请求
  useEffect(() => {
    abortRef.current?.abort();
    setFetchingModels(false);
    setFetchError(null);
    if (modelCache.has(cacheKey)) {
      setFetchedModels(modelCache.get(cacheKey)!);
    } else {
      setFetchedModels(null);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [cacheKey]);

  // 点击外部关闭模型下拉
  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!comboRef.current?.contains(e.target as Node)) {
        setDropdownOpen(false);
        setIsFiltering(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [dropdownOpen]);

  const applyPreset = (next: AiPreset) => {
    if (next.id === presetId) return;
    abortRef.current?.abort();
    setFetchingModels(false);
    setFetchError(null);
    setFetchedModels(null);
    setDropdownOpen(false);
    setIsFiltering(false);

    // 先保存当前提供商的独立配置，再读取目标提供商自己的配置
    const profiles = buildProfiles(value.profiles, presetId, {
      apiKey: value.apiKey,
      model: value.model,
      baseUrl: activePreset.requiresBaseUrl ? value.baseUrl : undefined,
    });
    const nextSaved = profiles[next.id];

    onChange({
      ...value,
      presetId: next.id,
      provider: next.provider,
      baseUrl: next.requiresBaseUrl ? (nextSaved?.baseUrl ?? "") : next.baseUrl,
      model: nextSaved?.model ?? next.defaultModel,
      apiKey: nextSaved?.apiKey ?? "",
      profiles,
    });
  };

  const updateField = (patch: Partial<Pick<AiConfig, "baseUrl" | "apiKey" | "model">>) => {
    const next = { ...value, ...patch };
    const profilePatch: AiProviderProfile = {};
    if (patch.apiKey !== undefined) profilePatch.apiKey = patch.apiKey;
    if (patch.model !== undefined) profilePatch.model = patch.model;
    if (patch.baseUrl !== undefined && activePreset.requiresBaseUrl) {
      profilePatch.baseUrl = patch.baseUrl;
    }
    onChange({
      ...next,
      profiles: buildProfiles(value.profiles, presetId, profilePatch),
    });
  };

  const handleApiKeyPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    if (!pasted) return;
    const input = e.currentTarget;
    const start = input.selectionStart ?? value.apiKey.length;
    const end = input.selectionEnd ?? value.apiKey.length;
    const nextKey = (value.apiKey.slice(0, start) + pasted + value.apiKey.slice(end)).trim();
    if (checkCanFetch(effectiveBaseUrl, nextKey)) {
      window.setTimeout(() => {
        void runFetchModels(false, { apiKey: nextKey });
      }, 0);
    }
  };

  const allModels = useMemo(() => {
    if (fetchedModels && fetchedModels.length > 0) return fetchedModels;
    return activePreset.fallbackModels;
  }, [activePreset.fallbackModels, fetchedModels]);

  const filteredModels = useMemo(() => {
    const q = value.model.trim().toLowerCase();
    if (!isFiltering || !q) return allModels;
    return allModels.filter((id) => id.toLowerCase().includes(q));
  }, [allModels, isFiltering, value.model]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [filteredModels.length, dropdownOpen]);

  const selectModel = (id: string) => {
    updateField({ model: id });
    setDropdownOpen(false);
    setIsFiltering(false);
  };

  const handleModelFocus = () => {
    setDropdownOpen(true);
    setIsFiltering(false);
    if (canFetchModels && !fetchedModels && !fetchingModels && !fetchError) {
      void runFetchModels(false);
    }
  };

  const handleModelKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen) {
      if (e.key === "ArrowDown") {
        setDropdownOpen(true);
        e.preventDefault();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => (filteredModels.length ? (i + 1) % filteredModels.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) =>
        filteredModels.length ? (i - 1 + filteredModels.length) % filteredModels.length : 0
      );
    } else if (e.key === "Enter" && filteredModels[highlightIdx]) {
      e.preventDefault();
      selectModel(filteredModels[highlightIdx]);
    } else if (e.key === "Escape") {
      setDropdownOpen(false);
      setIsFiltering(false);
    }
  };

  return (
    <div className="ai-config-form">
      <div className="field-group">
        <label className="field-label">{t("auth.providerLabel")}</label>
        <div className="provider-grid" role="group" aria-label={t("auth.providerLabel")}>
          {AI_PRESETS.map((p) => {
            const active = presetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`provider-card${active ? " active" : ""}`}
                aria-pressed={active}
                onClick={() => applyPreset(p)}
              >
                <span className="provider-card-icon">
                  <ProviderIcon id={p.id} size={15} />
                </span>
                <span className="provider-card-name">
                  {p.id === "custom" ? t("auth.providerCustom") : p.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activePreset.requiresBaseUrl && (
        <div className="field-group">
          <label className="field-label">{t("settings.baseUrl")}</label>
          <input
            className="field-input"
            value={value.baseUrl}
            onChange={(e) => {
              onChange({
                ...value,
                presetId: "custom",
                provider: "openai-compatible",
                baseUrl: e.target.value,
                profiles: buildProfiles(value.profiles, "custom", { baseUrl: e.target.value }),
              });
            }}
            onBlur={() => {
              if (canFetchModels && !fetchedModels && !fetchingModels) {
                void runFetchModels(false);
              }
            }}
            placeholder={activePreset.baseUrlPlaceholder}
          />
          <span className="field-hint">{t("auth.customUrlHint")}</span>
        </div>
      )}

      <div className="field-group">
        <label className="field-label">{apiKeyLabel ?? t("settings.apiKey")}</label>
        <div className="input-with-action">
          <input
            className="field-input"
            type={showKey ? "text" : "password"}
            value={value.apiKey}
            onChange={(e) => updateField({ apiKey: e.target.value })}
            onPaste={handleApiKeyPaste}
            onBlur={() => {
              if (canFetchModels && !fetchedModels && !fetchingModels) {
                void runFetchModels(false);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && canFetchModels) {
                e.preventDefault();
                void runFetchModels(false);
              }
            }}
            placeholder={activePreset.keyPlaceholder}
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="input-icon-btn"
            aria-label={showKey ? t("auth.hideKey") : t("auth.showKey")}
            onClick={() => setShowKey((s) => !s)}
          >
            {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
      </div>

      <div className="field-group" ref={comboRef}>
        <div className="field-label-row">
          <label className="field-label">{t("settings.model")}</label>
          <button
            type="button"
            className="model-refresh-btn"
            disabled={!canFetchModels || fetchingModels}
            onClick={() => void runFetchModels(true)}
            title={t("auth.refreshModels")}
          >
            {fetchingModels ? (
              <Loader2 size={12} className="spinning" />
            ) : (
              <RefreshCw size={12} />
            )}
            <span>{fetchingModels ? t("auth.fetchingModels") : t("auth.refreshModels")}</span>
          </button>
        </div>

        <div className="model-combobox">
          <div className="input-with-action">
            <input
              className="field-input"
              role="combobox"
              aria-expanded={dropdownOpen}
              aria-autocomplete="list"
              value={value.model}
              onFocus={handleModelFocus}
              onChange={(e) => {
                updateField({ model: e.target.value });
                setDropdownOpen(true);
                setIsFiltering(true);
              }}
              onKeyDown={handleModelKeyDown}
              placeholder={activePreset.defaultModel || t("auth.modelPlaceholder")}
              autoComplete="off"
              spellCheck={false}
            />
            {allModels.length > 0 && (
              <button
                type="button"
                className="input-icon-btn"
                aria-label={t("auth.toggleModelList")}
                onClick={() => {
                  const nextOpen = !dropdownOpen;
                  setDropdownOpen(nextOpen);
                  setIsFiltering(false);
                  if (nextOpen && canFetchModels && !fetchedModels && !fetchingModels && !fetchError) {
                    void runFetchModels(false);
                  }
                }}
              >
                <ChevronDown
                  size={15}
                  style={{
                    transform: dropdownOpen ? "rotate(180deg)" : undefined,
                    transition: "transform 0.16s ease",
                  }}
                />
              </button>
            )}
          </div>

          {dropdownOpen && allModels.length > 0 && (
            <div className="model-dropdown" role="listbox">
              {filteredModels.length > 0 ? (
                filteredModels.map((id, idx) => {
                  const selected = id === value.model;
                  const active = idx === highlightIdx;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`model-option${selected ? " selected" : ""}${active ? " active" : ""}`}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectModel(id);
                      }}
                    >
                      <span className="model-option-id">{id}</span>
                      {selected && <Check size={14} className="model-option-check" />}
                    </button>
                  );
                })
              ) : (
                <div className="model-empty">{t("auth.modelNoMatch")}</div>
              )}
            </div>
          )}
        </div>

        {fetchedModels && fetchedModels.length > 0 && !fetchingModels && (
          <span className="field-hint field-hint-ok">
            {t("auth.modelsLoaded", { count: fetchedModels.length })}
          </span>
        )}
        {fetchError && !fetchingModels && (
          <span className="field-hint">
            {fetchError === "CORS" ? t("auth.modelsFetchCors") : t("auth.modelsFetchFallback")}
          </span>
        )}
      </div>

      {showThinkingToggle && (
        <label className="toggle-row">
          <span className="toggle-copy">
            <span className="toggle-title">{t("settings.thinkingLabel")}</span>
            <span className="toggle-hint">{t("settings.thinkingHint")}</span>
          </span>
          <input
            type="checkbox"
            checked={Boolean(value.enableThinking)}
            onChange={(e) => onChange({ ...value, enableThinking: e.target.checked })}
          />
        </label>
      )}
    </div>
  );
}
