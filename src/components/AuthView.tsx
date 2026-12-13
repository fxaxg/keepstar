import { useState } from "react";
import { useI18n } from "../i18n";
import { storage } from "../lib/db";
import { fetchViewerLogin } from "../lib/github";

interface AuthViewProps {
  step: 1 | 2;
  login: string | null;
  authError: string | null;
  onPatAuthorized: (token: string, login: string) => void;
  onFinishOnboarding: () => void;
}

export function AuthView({
  step,
  login,
  authError,
  onPatAuthorized,
  onFinishOnboarding,
}: AuthViewProps) {
  const { t } = useI18n();
  const [showPat, setShowPat] = useState(false);
  const [pat, setPat] = useState("");
  const [patLoading, setPatLoading] = useState(false);
  const [error, setError] = useState<string | null>(authError);

  const initialAi = storage.getAiConfig();
  const [baseUrl, setBaseUrl] = useState(initialAi.baseUrl);
  const [model, setModel] = useState(initialAi.model);
  const [apiKey, setApiKey] = useState(initialAi.apiKey);

  const handlePatSubmit = async () => {
    const trimmed = pat.trim();
    if (!trimmed) return;
    setPatLoading(true);
    setError(null);
    try {
      const userLogin = await fetchViewerLogin(trimmed);
      onPatAuthorized(trimmed, userLogin);
    } catch (e) {
      setError(String(e));
    } finally {
      setPatLoading(false);
    }
  };

  const handleSaveAi = () => {
    setError(null);
    const isLocal = baseUrl.includes("localhost") || baseUrl.includes("127.0.0.1");
    if (!baseUrl.trim() || !model.trim()) {
      setError(t("auth.errMissingEndpoint"));
      return;
    }
    if (!apiKey.trim() && !isLocal) {
      setError(t("auth.errMissingKey"));
      return;
    }
    storage.saveAiConfig({
      baseUrl: baseUrl.trim(),
      model: model.trim(),
      apiKey: apiKey.trim(),
    });
    storage.setOnboarded(true);
    onFinishOnboarding();
  };

  const handleSkipAi = () => {
    storage.setOnboarded(true);
    onFinishOnboarding();
  };

  return (
    <section className="center-card">
      <div className="step-indicator">
        <span className={`step-pill ${step === 1 ? "active" : "done"}`}>
          {step > 1 ? t("auth.step1Done") : t("auth.step1")}
        </span>
        <span className="step-line" />
        <span className={`step-pill ${step === 2 ? "active" : ""}`}>{t("auth.step2")}</span>
      </div>

      {step === 1 ? (
        <>
          <div>
            <h1 className="center-title">{t("auth.title")}</h1>
            <p className="center-sub">{t("auth.subtitle")}</p>
          </div>

          {error && <p className="error-text">{error}</p>}

          <div className="btn-row">
            <button
              className="btn-primary"
              onClick={() => {
                window.location.href = "/api/auth/login";
              }}
            >
              {t("auth.loginBtn")}
            </button>
          </div>

          {!showPat ? (
            <button type="button" className="skip-step-btn" onClick={() => setShowPat(true)}>
              {t("auth.patToggle")}
            </button>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="field-group">
                <label className="field-label">{t("auth.patLabel")}</label>
                <input
                  className="field-input"
                  type="password"
                  placeholder="ghp_... / github_pat_..."
                  value={pat}
                  onChange={(e) => setPat(e.target.value)}
                />
              </div>
              <button
                className="btn-ghost"
                disabled={patLoading || !pat.trim()}
                onClick={handlePatSubmit}
              >
                {patLoading ? t("auth.patVerifying") : t("auth.patVerify")}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div>
            <h1 className="center-title">
              {login ? t("auth.aiTitleWelcome", { login }) : t("auth.aiTitleDefault")}
            </h1>
            <p className="center-sub">
              <strong>{t("auth.aiRecommendPrefix")}</strong>
              {t("auth.aiRecommendBody")}
            </p>
          </div>

          <div className="field-group">
            <label className="field-label">{t("auth.baseUrlLabel")}</label>
            <input
              className="field-input"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://api.openai.com/v1"
            />
          </div>

          <div className="field-group">
            <label className="field-label">{t("auth.modelLabel")}</label>
            <input
              className="field-input"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="gpt-4o-mini / deepseek-chat / gemini-2.5-flash"
            />
          </div>

          <div className="field-group">
            <label className="field-label">{t("auth.apiKeyLabel")}</label>
            <input
              className="field-input"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
            />
          </div>

          {error && <p className="error-text">{error}</p>}

          <div className="btn-row">
            <button className="btn-primary" onClick={handleSaveAi}>
              {t("auth.saveAndStart")}
            </button>
          </div>

          <button className="skip-step-btn" type="button" onClick={handleSkipAi}>
            {t("auth.skipAi")}
          </button>
        </>
      )}
    </section>
  );
}
