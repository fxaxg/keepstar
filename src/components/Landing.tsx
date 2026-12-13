import { BookOpen, ChevronDown, GalleryHorizontalEnd, Heart, Play, Sparkles } from "lucide-react";
import { useI18n } from "../i18n";
import { GithubIcon } from "./Brand";
import { Dialog } from "./Dialog";
import { StarGlyph, type StarTone } from "./StarGlyph";
import "./landing.css";

export function Landing({ onLogin, onDemo }: { onLogin: () => void; onDemo: () => void }) {
  const { t } = useI18n();
  return (
    <section className="hero-copy">
      <h1>{t("landing.first")}<em>{t("landing.second")}</em></h1>
      <p>{t("landing.intro")}</p>
      <div className="hero-actions">
        <button className="action warm" onClick={onLogin}><GithubIcon />{t("landing.login")}</button>
        <button className="action" onClick={onDemo}><Play size={16} fill="currentColor" />{t("landing.try")}</button>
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
        {[1, 2, 3, 4].map(i => (
          <details key={i}>
            <summary>{t("landing.q" + i)}<ChevronDown size={16} /></summary>
            <p className="center-sub">{t("landing.a" + i)}</p>
          </details>
        ))}
      </section>
    </Dialog>
  );
}
