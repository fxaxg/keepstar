import { Dialog } from "./Dialog";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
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

  useEffect(() => {
    if (!open) return;
    const cfg = storage.getAiConfig();
    setBaseUrl(cfg.baseUrl);
    setModel(cfg.model);
    setApiKey(cfg.apiKey);
    setEnableThinking(Boolean(cfg.enableThinking));
  }, [open]);

  if (!open) return null;

  const handleSave = () => {
    storage.saveAiConfig({
      baseUrl: baseUrl.trim(),
      model: model.trim(),
      apiKey: apiKey.trim(),
      enableThinking,
    });
    onSaved();
    onClose();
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

        <div className="btn-row">
          <button className="btn-ghost" onClick={onClose}>
            {t("settings.cancel")}
          </button>
          <button className="btn-primary" onClick={handleSave}>
            {t("settings.save")}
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
