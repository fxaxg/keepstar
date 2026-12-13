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
  if (!open) return null;

  return (
    <div className="backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label="告别清单">
        <div className="drawer-header">
          <div>
            <div className="drawer-title">告别清单（{items.length}）</div>
            <div className="drawer-sub">确认同步前不会取消任何 GitHub Star</div>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </div>

        <div className="drawer-list">
          {items.length === 0 ? (
            <div className="drawer-empty">
              还没有待道别的项目。
              <br />
              向左滑动或点击「道别」的仓库会暂存在这里，随时可以反悔。
            </div>
          ) : (
            items.map((item) => (
              <div className="farewell-item" key={item.id}>
                <div className="farewell-info">
                  <div className="farewell-repo">
                    {item.owner}/{item.name}
                  </div>
                  <div className="farewell-note">
                    已陪伴 {item.starredDuration} · {item.lang}
                  </div>
                </div>
                <button className="restore-btn" onClick={() => onRestore(item.id)}>
                  找回
                </button>
              </div>
            ))
          )}
        </div>

        <div className="drawer-footer">
          {items.length > 0 && (
            <button className="btn-danger" disabled={committing} onClick={onCommitAll}>
              {committing ? "正在同步取消 Star…" : `确认同步取消 Star（${items.length} 个）`}
            </button>
          )}
          <div className="drawer-tip">取消 Star 后不可恢复原 Star 时间戳，请确认无误再同步</div>
        </div>
      </aside>
    </div>
  );
}
