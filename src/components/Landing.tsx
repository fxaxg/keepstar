import { BookOpen, ChevronDown, GalleryHorizontalEnd, Heart, Play } from "lucide-react";
import { useI18n } from "../i18n";
import { GithubIcon } from "./Brand";
import { Dialog } from "./Dialog";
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
