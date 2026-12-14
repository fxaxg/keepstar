import { Check, Loader2, Play, Sparkles } from "lucide-react";
import { GithubIcon } from "./Brand";
import { useState } from "react";
import { useI18n } from "../i18n";
import { testAiConnection } from "../lib/ai";
import { storage } from "../lib/db";
import { fetchViewerLogin } from "../lib/github";

type AuthViewProps =
  | { step: 1; authError: string | null; onDemo: () => void; onPatAuthorized: (token: string, login: string) => void }
  | { step: 2; login: string | null; onFinishOnboarding: () => void };

export function AuthView(props: AuthViewProps) {
  const { step } = props;
  const { t } = useI18n();
  const [showPat, setShowPat] = useState(false);
  const [pat, setPat] = useState("");
  const [patLoading, setPatLoading] = useState(false);
  const missingOauth = step === 1 && props.authError === "missing_oauth_config";
  const [error, setError] = useState<string | null>(
    step === 1 && props.authError
      ? missingOauth ? t("auth.missingOauth") : t("auth.errOauth", { reason: props.authError })
      : null
  );

  const initialAi = storage.getAiConfig();
  const [baseUrl, setBaseUrl] = useState(initialAi.baseUrl);
  const [model, setModel] = useState(initialAi.model);
  const [apiKey, setApiKey] = useState(initialAi.apiKey);
  const [testingAi, setTestingAi] = useState(false);

  const handlePatSubmit = async () => {
    const trimmed = pat.trim();
    if (props.step !== 1 || !trimmed) return;
    setPatLoading(true);
    setError(null);
    try {
      const userLogin = await fetchViewerLogin(trimmed);
      props.onPatAuthorized(trimmed, userLogin);
    } catch (e) {
      setError(String(e));
    } finally {
      setPatLoading(false);
    }
  };

  const handleSaveAi = async () => {
    if (testingAi) return;
    setError(null);
    const trimmedUrl = baseUrl.trim();
    const trimmedModel = model.trim();
    const trimmedKey = apiKey.trim();
    const isLocal = trimmedUrl.includes("localhost") || trimmedUrl.includes("127.0.0.1");
    if (!trimmedUrl || !trimmedModel) {
      setError(t("auth.errMissingEndpoint"));
      return;
    }
    if (!trimmedKey && !isLocal) {
      setError(t("auth.errMissingKey"));
      return;
    }
    const cfg = { baseUrl: trimmedUrl, model: trimmedModel, apiKey: trimmedKey };
    setTestingAi(true);
    try {
      await testAiConnection(cfg);
      storage.saveAiConfig(cfg);
      storage.setOnboarded(true);
      if (props.step === 2) props.onFinishOnboarding();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg === "TIMEOUT" ? t("auth.errAiTimeout") : t("auth.errAiConnect", { reason: msg }));
    } finally {
      setTestingAi(false);
    }
  };

  const handleSkipAi = () => {
    storage.setOnboarded(true);
    if (props.step === 2) props.onFinishOnboarding();
  };

  return (
    <section className="center-card">
      <div className="step-indicator">
        <span className={`step-pill ${step === 1 ? "active" : "done"}`} aria-current={step === 1 ? "step" : undefined}>
          {step > 1 && <Check size={13} />}{t("auth.step1")}
        </span>
        <span className={`step-line${step > 1 ? " done" : ""}`} />
        <span className={`step-pill ${step === 2 ? "active" : ""}`} aria-current={step === 2 ? "step" : undefined}>
          {t("auth.step2")}
        </span>
      </div>

      {step === 1 ? (
        <>
          <div>
            <h1 className="center-title">{t("auth.title")}</h1>
            <p className="center-sub">{t("auth.subtitle")}</p>
          </div>

          {error && <p role="alert" className="error-text">{error}</p>}

          <div className="btn-row">
            {missingOauth ? (
              <button className="btn-primary" onClick={props.onDemo}>
                <Play size={16} />{t("landing.try")}
              </button>
            ) : (
              <button className="btn-primary" onClick={() => window.location.assign("/api/auth/login")}>
                <GithubIcon size={19} />{t("auth.loginBtn")}
              </button>
            )}
          </div>

          {!showPat ? (
            <button type="button" className="skip-step-btn" onClick={() => setShowPat(true)}>
              {t("auth.patToggle")}
            </button>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="field-group">
                <label className="field-label" htmlFor="pat">{t("auth.patLabel")}</label>
                <input
                  className="field-input"
                  type="password"
                  id="pat"
                  autoFocus
                  onKeyDown={e => { if (e.key === "Enter" && !patLoading) handlePatSubmit(); }}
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
              {props.login ? t("auth.aiTitleWelcome", { login: props.login }) : t("auth.aiTitleDefault")}
            </h1>
            <p className="center-sub">{t("auth.aiRecommendBody")}</p>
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

          {error && <p role="alert" className="error-text">{error}</p>}

          <div className="btn-row">
            <button className="btn-ghost" type="button" disabled={testingAi} onClick={handleSkipAi}>
              {t("auth.skipAi")}
            </button>
            <button className="btn-primary" type="button" disabled={testingAi} onClick={handleSaveAi}>
              {testingAi ? <Loader2 size={16} className="spinning" /> : <Sparkles size={16} />}
              {testingAi ? t("auth.testingAi") : t("auth.saveAndStart")}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
