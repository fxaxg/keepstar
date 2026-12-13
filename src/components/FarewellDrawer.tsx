import { useI18n } from "../i18n";
import type { FarewellItem } from "../types";

interface FarewellDrawerProps {
  open: boolean;
  items: FarewellItem[];
  committing: boolean;
  onClose: () => void;
  onRestore: (id: string) => void;
  onCommitAll: () => void;
}

export function FarewellDrawer({
  open,
  items,
  committing,
  onClose,
  onRestore,
  onCommitAll,
}: FarewellDrawerProps) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div className="backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div className="drawer-title">{t("drawer.title", { count: items.length })}</div>
            <div className="drawer-sub">{t("drawer.subtitle")}</div>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="drawer-list">
          {items.length === 0 ? (
            <div className="drawer-empty">
              {t("drawer.emptyLine1")}
              <br />
              {t("drawer.emptyLine2")}
            </div>
          ) : (
            items.map((item) => (
              <div className="farewell-item" key={item.id}>
                <div className="farewell-info">
                  <div className="farewell-repo">
                    {item.owner}/{item.name}
                  </div>
                  <div className="farewell-note">
                    {t("drawer.itemNote", { duration: item.starredDuration, lang: item.lang })}
                  </div>
                </div>
                <button className="restore-btn" onClick={() => onRestore(item.id)}>
                  {t("drawer.restore")}
                </button>
              </div>
            ))
          )}
        </div>

        <div className="drawer-footer">
          {items.length > 0 && (
            <button className="btn-danger" disabled={committing} onClick={onCommitAll}>
              {committing
                ? t("drawer.committing")
                : t("drawer.commitBtn", { count: items.length })}
            </button>
          )}
          <div className="drawer-tip">{t("drawer.tip")}</div>
        </div>
      </aside>
    </div>
  );
}
