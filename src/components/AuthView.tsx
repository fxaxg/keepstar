import { Check, Loader2, Play, Sparkles } from "lucide-react";
import { AiConfigForm } from "./AiConfigForm";
import { GithubIcon } from "./Brand";
import { useState } from "react";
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
import { fetchViewerLogin } from "../lib/github";
import type { AiConfig } from "../types";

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

  const [aiCfg, setAiCfg] = useState<AiConfig>(() => storage.getAiConfig());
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
    const presetId = matchAiPresetId(aiCfg);
    const preset = getAiPreset(presetId);
    const trimmedUrl = preset.requiresBaseUrl ? normalizeBaseUrl(aiCfg.baseUrl) : preset.baseUrl;
    const trimmedModel = aiCfg.model.trim();
    const trimmedKey = aiCfg.apiKey.trim();
    const isLocal = isLocalBaseUrl(trimmedUrl);

    if (!trimmedUrl || !trimmedModel) {
      setError(t("auth.errMissingEndpoint"));
      return;
    }
    if (!trimmedKey && !isLocal) {
      setError(t("auth.errMissingKey"));
      return;
    }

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

    setTestingAi(true);
    try {
      await testAiConnection(cfg);
      storage.saveAiConfig(cfg);
      storage.setOnboarded(true);
      if (props.step === 2) props.onFinishOnboarding();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === "TIMEOUT") setError(t("auth.errAiTimeout"));
      else if (isCorsOrNetworkError(e)) setError(t("auth.errAiCors"));
      else setError(t("auth.errAiConnect", { reason: msg }));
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

          <AiConfigForm
            value={aiCfg}
            onChange={(next) => {
              setAiCfg(next);
              if (error) setError(null);
            }}
            apiKeyLabel={t("auth.apiKeyLabel")}
          />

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
