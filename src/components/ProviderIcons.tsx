import { SlidersHorizontal } from "lucide-react";
import type { AiPresetId } from "../types";

interface ProviderIconProps {
  id: AiPresetId;
  size?: number;
}

export function ProviderIcon({ id, size = 15 }: ProviderIconProps) {
  switch (id) {
    case "deepseek":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19.86 7.56c-.48-.18-.94.15-1.15.53-.34.62-.76 1.15-1.26 1.54-.21-.56-.62-1.08-1.21-1.36-.34-.16-.75-.08-.96.22-.27.38-.19.93.13 1.28.21.23.34.51.37.82-.98.48-2.16.64-3.38.33-1.7-.43-2.99-1.72-3.91-3.17-.5-.79-1.02-1.57-1.76-2.15-.74-.58-1.74-.88-2.66-.56-.64.22-1.14.79-1.32 1.44-.27.98-.03 2.08.43 2.98.61 1.19 1.54 2.18 2.57 3.01.35.28.72.54 1.1.78-.52.16-1.08.2-1.63.1-.45-.08-.89.22-.97.67-.08.45.22.89.67.97 1.36.25 2.78.02 4.02-.59 1.58.78 3.43 1.07 5.21.66 2.15-.49 4.01-1.95 4.92-3.97.43-.96.65-2.01.66-3.06 0-.55-.27-1.1-.8-1.34-.02-.01-.04-.01-.07-.03Z" />
          <circle cx="15.4" cy="13.1" r="1.15" fill="var(--bg-elevated)" />
        </svg>
      );
    case "openai":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.06 6.06 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9 5.98 5.98 0 0 0 4.5 2.01 6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.73-7.07Zm-9.02 12.6a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5Zm-9.66-4.13a4.47 4.47 0 0 1-.53-3.01l.14.08 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06l-4.84 2.79a4.5 4.5 0 0 1-6.14-1.64ZM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9Zm16.6 3.86-5.83-3.37 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.41-.68Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.8.8 0 0 0-.39.68l-.01 6.72Zm1.1-2.36 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z" />
        </svg>
      );
    case "anthropic":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M13.83 3.2h3.15l5.42 17.6h-3.16l-1.12-3.82h-5.34l-1.12 3.82H8.5L13.83 3.2Zm.02 11.1h3.22l-1.61-5.56-1.61 5.56ZM6.97 3.2h3.16l-5.38 17.6H1.6L6.97 3.2Z" />
        </svg>
      );
    case "google":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 1.5c.38 4.94 3.56 8.12 8.5 8.5-4.94.38-8.12 3.56-8.5 8.5-.38-4.94-3.56-8.12-8.5-8.5 4.94-.38 8.12-3.56 8.5-8.5Zm7.2 14.3c.2 1.68 1.22 2.7 2.9 2.9-1.68.2-2.7 1.22-2.9 2.9-.2-1.68-1.22-2.7-2.9-2.9 1.68-.2 2.7-1.22 2.9-2.9Z" />
        </svg>
      );
    case "openrouter":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="5" cy="12" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="19" cy="6.5" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="19" cy="17.5" r="2.2" fill="currentColor" stroke="none" />
          <path d="M7.2 12h4.2c1.8 0 2.6-5.5 5.4-5.5" />
          <path d="M11.4 12c1.8 0 2.6 5.5 5.4 5.5" />
        </svg>
      );
    case "custom":
      return <SlidersHorizontal size={size} aria-hidden="true" />;
  }
}
