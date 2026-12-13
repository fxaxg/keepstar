import { useState } from "react";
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
      setError("请填写 Base URL 和模型名称，或点击下方「暂时跳过」。");
      return;
    }
    if (!apiKey.trim() && !isLocal) {
      setError("请填写 API Key，或点击下方「暂时跳过」。");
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
      <div className="step-indicator" aria-label="引导步骤">
        <span className={`step-pill ${step === 1 ? "active" : "done"}`}>
          {step > 1 ? "✓ 1. 连接 GitHub" : "1. 连接 GitHub"}
        </span>
        <span className="step-line" />
        <span className={`step-pill ${step === 2 ? "active" : ""}`}>2. 解锁 AI 速览</span>
      </div>

      {step === 1 ? (
        <>
          <div>
            <h1 className="center-title">重温你曾点亮的星海</h1>
            <p className="center-sub">
              像刷照片一样回顾你的 GitHub Star。数据仅缓存在当前浏览器，服务器不保存任何个人记录。
            </p>
          </div>

          {error && <p className="error-text">{error}</p>}

          <div className="btn-row">
            <button
              className="btn-primary"
              onClick={() => {
                window.location.href = "/api/auth/login";
              }}
            >
              使用 GitHub 一键登录
            </button>
          </div>

          {!showPat ? (
            <button
              type="button"
              className="skip-step-btn"
              onClick={() => setShowPat(true)}
            >
              或使用 Personal Access Token 登录
            </button>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="field-group">
                <label className="field-label">GitHub Personal Access Token（需 public_repo / read:user）</label>
                <input
                  className="field-input"
                  type="password"
                  placeholder="ghp_... 或 github_pat_..."
                  value={pat}
                  onChange={(e) => setPat(e.target.value)}
                />
              </div>
              <button
                className="btn-ghost"
                disabled={patLoading || !pat.trim()}
                onClick={handlePatSubmit}
              >
                {patLoading ? "正在验证…" : "使用 Token 进入下一步"}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div>
            <h1 className="center-title">
              {login ? `欢迎回来，@${login}` : "最后一步，点亮 AI 记忆速览"}
            </h1>
            <p className="center-sub">
              <strong>推荐配置：</strong>接入 AI 后，每张卡片都会把晦涩的仓库浓缩成两句有时代感的大白话，让你 3 秒想起当年为何收藏它。
            </p>
          </div>

          <div className="field-group">
            <label className="field-label">Base URL（支持 OpenAI / DeepSeek / 中转站）</label>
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
            <label className="field-label">API Key（仅存在本机浏览器）</label>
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
              保存并开启星海 ✦
            </button>
          </div>

          <button className="skip-step-btn" type="button" onClick={handleSkipAi}>
            暂时跳过，先直接看仓库原简介 →
          </button>
        </>
      )}
    </section>
  );
}
