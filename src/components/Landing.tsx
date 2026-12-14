import { BookOpen, ChevronDown, ExternalLink, GalleryHorizontalEnd, Heart, Play, Sparkles } from "lucide-react";
import { useI18n } from "../i18n";
import { GithubIcon } from "./Brand";
import { Dialog } from "./Dialog";
import { HeroStar } from "./HeroStar";
import { StarGlyph, type StarTone } from "./StarGlyph";
import "./landing.css";

interface LandingProps {
  onLogin: () => void;
  onPick: () => void;
}

export function Landing({ onLogin, onPick }: LandingProps) {
  const { t } = useI18n();
  const title = t("landing.title");
  return (
    <section className="hero-copy landing">
      <div className="hero-title">
        <h1 aria-label={title}>
          {Array.from(title, (char, index) => (
            <span key={index} aria-hidden="true" data-char={char} style={{ animationDelay: `${-index * .42}s` }}>{char}</span>
          ))}
        </h1>
        <HeroStar label={t("sky.pick")} onPick={onPick} />
        <svg className="hero-glints" viewBox="0 0 70 80" aria-hidden="true">
          <path d="M40 2Q42 24 58 26Q42 28 40 50Q38 28 22 26Q38 24 40 2Z" />
          <path d="M11 34Q12 45 21 46Q12 47 11 58Q10 47 1 46Q10 45 11 34Z" />
          <circle cx="48" cy="68" r="3.2" />
        </svg>
      </div>
      <div className="hero-subtitle">
        {t("landing.first")}<em>{t("landing.second")}
          <svg viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true">
            <path d="M1 8C20 1 83 -3 118 5Q121 7 118 8C77 4 35 5 2 10Z" />
          </svg>
        </em>{t("landing.third")}
      </div>
      <p>{t("landing.intro")}</p>
      <div className="hero-actions">
        <button className="action warm" onClick={onLogin}><GithubIcon />{t("landing.login")}</button>
        <button className="action" onClick={onPick}><Play size={16} fill="currentColor" />{t("landing.try")}</button>
      </div>
    </section>
  );
}

export function Guide({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const statusItems: Array<{ tone: StarTone; key: string }> = [
    { tone: "active", key: "active" },
    { tone: "quiet", key: "quiet" },
    { tone: "archived", key: "archived" },
    { tone: "unknown", key: "unknown" },
  ];
  const bondItems: Array<{ tone: StarTone; variant: "own" | "pr" | "kept"; key: string }> = [
    { tone: "active", variant: "own", key: "own" },
    { tone: "active", variant: "pr", key: "pr" },
    { tone: "quiet", variant: "kept", key: "kept" },
  ];

  return (
    <Dialog kind="guide" label={t("landing.guide")} onClose={onClose}>
      <section className="center-card guide">
        <h2>{t("landing.guideTitle")}</h2>
        {[BookOpen, GalleryHorizontalEnd, Heart].map((Icon, i) => (
          <div key={i}>
            <h3><Icon size={18} />{t("landing.guide" + (i + 1))}</h3>
            <p className="center-sub">{t("landing.body" + (i + 1))}</p>
          </div>
        ))}
        <div>
          <h3><Sparkles size={18} />{t("landing.starAtlasTitle")}</h3>
        </div>
        <div className="guide-atlas">
          <div className="guide-atlas-title">{t("landing.starAtlasColors")}</div>
          <div className="guide-star-grid">
            {statusItems.map(item => (
              <div className="guide-star-item" key={item.key}>
                <StarGlyph tone={item.tone} />
                <div className="guide-star-copy">
                  <span className="guide-star-name">{t("sky." + item.key)}</span>
                  <span className="guide-star-desc">{t("landing.starDesc_" + item.key)}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="guide-atlas-divider" />
          <div className="guide-atlas-title">{t("landing.starAtlasBonds")}</div>
          <div className="guide-star-grid">
            {bondItems.map(item => (
              <div className="guide-star-item" key={item.key}>
                <StarGlyph tone={item.tone} variant={item.variant} />
                <div className="guide-star-copy">
                  <span className="guide-star-name">{t("landing.starBond_" + item.key)}</span>
                  <span className="guide-star-desc">{t("landing.starBondDesc_" + item.key)}</span>
                </div>
              </div>
            ))}
          </div>
          <p className="guide-atlas-note">{t("landing.starAtlasSizeNote")}</p>
        </div>
        <h3>{t("landing.faq")}</h3>
        {[2, 3, 4].map(i => (
          <details key={i}>
            <summary>{t("landing.q" + i)}<ChevronDown size={16} /></summary>
            <p className="center-sub">{t("landing.a" + i)}</p>
          </details>
        ))}
        <a
          className="guide-repo-link"
          href="https://github.com/fxaxg/keepstar"
          target="_blank"
          rel="noopener noreferrer"
        >
          <GithubIcon size={16} />
          <span>{t("landing.repo")}</span>
          <ExternalLink size={14} className="guide-repo-arrow" />
        </a>
      </section>
    </Dialog>
  );
}
