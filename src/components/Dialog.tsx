import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n } from "../i18n";

interface DialogProps {
  children: ReactNode;
  label: string;
  onClose: () => void;
  kind?: "drawer" | "guide" | "cover" | "auth" | "settings" | "search";
}

export function Dialog({ children, label, onClose, kind = "settings" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdropDownRef = useRef(false);
  const { t } = useI18n();

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, [kind]);

  return (
    <dialog
      className={`overlay overlay-${kind}`}
      aria-label={label}
      ref={ref}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onPointerDown={(e) => { backdropDownRef.current = e.target === e.currentTarget; }}
      onClick={(e) => {
        const shouldClose = backdropDownRef.current && e.target === e.currentTarget;
        backdropDownRef.current = false;
        if (shouldClose) onClose();
      }}
    >
      <div className="dialog-content">
        <button type="button" className="close-btn" onClick={onClose} aria-label={t("landing.close")}>
          <X size={18} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
