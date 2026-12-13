import { useEffect, useState } from "react";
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
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    if (!open) return;
    const cfg = storage.getAiConfig();
    setBaseUrl(cfg.baseUrl);
    setModel(cfg.model);
    setApiKey(cfg.apiKey);
  }, [open]);

  if (!open) return null;

  const handleSave = () => {
    storage.saveAiConfig({
      baseUrl: baseUrl.trim(),
      model: model.trim(),
      apiKey: apiKey.trim(),
    });
    onSaved();
    onClose();
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div className="drawer-title">AI 记忆速览配置</div>
            <div className="drawer-sub">支持任意 OpenAI 兼容接口（仅保存在当前浏览器）</div>
          </div>
          <button className="close-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="field-group">
          <label className="field-label">Base URL</label>
          <input
            className="field-input"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
          />
        </div>

        <div className="field-group">
          <label className="field-label">Model</label>
          <input
            className="field-input"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder="gpt-4o-mini / deepseek-chat / gemini-2.5-flash"
          />
        </div>

        <div className="field-group">
          <label className="field-label">API Key</label>
          <input
            className="field-input"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
          />
        </div>

        <div className="btn-row">
          <button className="btn-ghost" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" onClick={handleSave}>
            保存配置
          </button>
        </div>

        {login && (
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
              <span>测试与重置（保留 AI 缓存）</span>
              <button className="ai-unlock-link" onClick={onResetProgress}>
                重置所有留存 / 告别记录
              </button>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>当前账号：@{login}</span>
              <button
                className="ai-unlock-link"
                style={{ color: "var(--leave)" }}
                onClick={onLogout}
              >
                退出并清空本地缓存
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
