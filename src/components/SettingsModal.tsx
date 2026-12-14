import { Loader2 } from "lucide-react";
import { AiConfigForm } from "./AiConfigForm";
import { Dialog } from "./Dialog";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import {
  getAiPreset,
  isCorsOrNetworkError,
  isLocalBaseUrl,
  matchAiPresetId,
  normalizeBaseUrl,
  testAiConnection,
} from "../lib/ai";
import { storage } from "../lib/db";
import type { AiConfig } from "../types";

interface SettingsModalProps {
  open: boolean;
  login: string | null;
  onClose: () => void;
  onSaved: () => void;
  onResetProgress: () => void;
  onLogout: () => void;
}

export function SettingsModal({
  open,
  login,
  onClose,
  onSaved,
  onResetProgress,
  onLogout,
}: SettingsModalProps) {
  const { t } = useI18n();
  const [aiCfg, setAiCfg] = useState<AiConfig>(() => storage.getAiConfig());
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAiCfg(storage.getAiConfig());
    setError(null);
    setTesting(false);
  }, [open]);

  if (!open) return null;

  const handleSave = async () => {
    if (testing) return;
    setError(null);
    const presetId = matchAiPresetId(aiCfg);
    const preset = getAiPreset(presetId);
    const trimmedUrl = preset.requiresBaseUrl ? normalizeBaseUrl(aiCfg.baseUrl) : preset.baseUrl;
    const trimmedModel = aiCfg.model.trim();
    const trimmedKey = aiCfg.apiKey.trim();
    const cfg: AiConfig = {
      presetId,
      provider: preset.provider,
      baseUrl: trimmedUrl,
      model: trimmedModel,
      apiKey: trimmedKey,
      enableThinking: Boolean(aiCfg.enableThinking),
      profiles: {
        ...aiCfg.profiles,
        [presetId]: {
          apiKey: trimmedKey,
          model: trimmedModel,
          baseUrl: preset.requiresBaseUrl ? trimmedUrl : undefined,
        },
      },
    };

    // 允许用户通过清空 Key（非本地接口）或地址来关闭 AI 速览
    const isLocal = isLocalBaseUrl(trimmedUrl);
    const wantsEnable = Boolean(trimmedUrl && trimmedModel && (trimmedKey || isLocal));
    if (!wantsEnable) {
      if (trimmedKey && (!trimmedUrl || !trimmedModel)) {
        setError(t("auth.errMissingEndpoint"));
        return;
      }
      storage.saveAiConfig(cfg);
      onSaved();
      onClose();
      return;
    }

    setTesting(true);
    try {
      await testAiConnection(cfg);
      storage.saveAiConfig(cfg);
      onSaved();
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === "TIMEOUT") setError(t("auth.errAiTimeout"));
      else if (isCorsOrNetworkError(e)) setError(t("auth.errAiCors"));
      else setError(t("auth.errAiConnect", { reason: msg }));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Dialog label={t("settings.title")} onClose={onClose}>
      <div className="modal-box">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div className="drawer-title">{t("settings.title")}</div>
            <div className="drawer-sub">{t("settings.subtitle")}</div>
          </div>
        </div>

        <AiConfigForm
          value={aiCfg}
          onChange={(next) => {
            setAiCfg(next);
            if (error) setError(null);
          }}
          showThinkingToggle
        />

        {error && <p role="alert" className="error-text">{error}</p>}

        <div className="btn-row">
          <button className="btn-ghost" disabled={testing} onClick={onClose}>
            {t("settings.cancel")}
          </button>
          <button className="btn-primary" disabled={testing} onClick={handleSave}>
            {testing && <Loader2 size={15} className="spinning" />}
            {testing ? t("auth.testingAi") : t("settings.save")}
          </button>
        </div>

        <div
          style={{
            borderTop: "1px solid var(--border)",
            paddingTop: 14,
            display: "flex",
            flexDirection: "column",
            gap: 10,
            fontSize: 12.5,
            color: "var(--text-secondary)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{t("settings.resetLabel")}</span>
            <button className="ai-unlock-link" onClick={onResetProgress}>
              {t("settings.resetBtn")}
            </button>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{login && t("settings.accountLabel", { login })}</span>
            <button
              className="ai-unlock-link"
              style={{ color: "var(--leave)" }}
              onClick={onLogout}
            >
              {t("settings.logoutBtn")}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
