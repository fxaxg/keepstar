import { Loader2 } from "lucide-react";
import { Dialog } from "./Dialog";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { testAiConnection } from "../lib/ai";
import { storage } from "../lib/db";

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
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [enableThinking, setEnableThinking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const cfg = storage.getAiConfig();
    setBaseUrl(cfg.baseUrl);
    setModel(cfg.model);
    setApiKey(cfg.apiKey);
    setEnableThinking(Boolean(cfg.enableThinking));
    setError(null);
    setTesting(false);
  }, [open]);

  if (!open) return null;

  const handleSave = async () => {
    if (testing) return;
    setError(null);
    const trimmedUrl = baseUrl.trim();
    const trimmedModel = model.trim();
    const trimmedKey = apiKey.trim();
    const cfg = { baseUrl: trimmedUrl, model: trimmedModel, apiKey: trimmedKey, enableThinking };

    // 允许用户通过清空 Key（非本地接口）或地址来关闭 AI 速览
    const isLocal = trimmedUrl.includes("localhost") || trimmedUrl.includes("127.0.0.1");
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
      setError(msg === "TIMEOUT" ? t("auth.errAiTimeout") : t("auth.errAiConnect", { reason: msg }));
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

        <div className="field-group">
          <label className="field-label">{t("settings.baseUrl")}</label>
          <input
            className="field-input"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
          />
        </div>

        <div className="field-group">
          <label className="field-label">{t("settings.model")}</label>
          <input
            className="field-input"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="gpt-4o-mini / deepseek-chat / gemini-2.5-flash"
          />
        </div>

        <div className="field-group">
          <label className="field-label">{t("settings.apiKey")}</label>
          <input
            className="field-input"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
          />
        </div>

        <label className="toggle-row">
          <span className="toggle-copy">
            <span className="toggle-title">{t("settings.thinkingLabel")}</span>
            <span className="toggle-hint">{t("settings.thinkingHint")}</span>
          </span>
          <input
            type="checkbox"
            checked={enableThinking}
            onChange={(e) => setEnableThinking(e.target.checked)}
          />
        </label>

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
