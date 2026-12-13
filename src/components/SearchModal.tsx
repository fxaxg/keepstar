import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { useI18n } from "../i18n";
import { starStatus } from "../lib/deck";
import type { RepoRecord } from "../types";
import { Dialog } from "./Dialog";
import { StarGlyph } from "./StarGlyph";

interface SearchModalProps {
  open: boolean;
  repos: RepoRecord[];
  login: string | null;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function SearchModal({ open, repos, login, onClose, onSelect }: SearchModalProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const loginLower = login?.toLowerCase() ?? "";

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  const searchable = useMemo(
    () => repos.filter(r => r.decision !== "unstarred" && r.decision !== "farewell"),
    [repos]
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return searchable.slice(0, 40);
    const scored: Array<{ repo: RepoRecord; score: number }> = [];
    for (const r of searchable) {
      const name = r.name.toLowerCase();
      const full = r.nameWithOwner.toLowerCase();
      const lang = (r.language ?? "").toLowerCase();
      const desc = (r.description ?? "").toLowerCase();
      const ai = (r.aiSummary ?? "").toLowerCase();
      let score = 0;
      if (name === q || full === q) score = 100;
      else if (name.startsWith(q)) score = 80;
      else if (full.includes(q)) score = 60;
      else if (lang === q) score = 45;
      else if (desc.includes(q) || ai.includes(q) || lang.includes(q)) score = 30;
      if (score > 0) scored.push({ repo: r, score });
    }
    scored.sort((a, b) => b.score - a.score || b.repo.stargazerCount - a.repo.stargazerCount);
    return scored.slice(0, 40).map(s => s.repo);
  }, [query, searchable]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!open) return null;

  const choose = (repo: RepoRecord) => {
    onClose();
    onSelect(repo.nameWithOwner);
  };

  return (
    <Dialog kind="search" label={t("search.title")} onClose={onClose}>
      <div className="search-box">
        <div className="search-input-row">
          <Search size={18} className="search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className="search-input"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t("search.placeholder", { count: searchable.length })}
            aria-label={t("search.title")}
            onKeyDown={e => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex(i => (results.length ? (i + 1) % results.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex(i => (results.length ? (i - 1 + results.length) % results.length : 0));
              } else if (e.key === "Enter" && results[activeIndex]) {
                e.preventDefault();
                choose(results[activeIndex]);
              }
            }}
          />
        </div>
        <div className="search-list" ref={listRef} role="listbox" aria-label={t("search.title")}>
          {results.length === 0 ? (
            <div className="search-empty">{t("search.empty")}</div>
          ) : (
            results.map((repo, idx) => {
              const status = starStatus(repo);
              const isOwn = Boolean(loginLower) && repo.owner.toLowerCase() === loginLower;
              const variant = isOwn ? "own" : repo.prs.length > 0 ? "pr" : repo.decision === "keep" ? "kept" : "plain";
              const isActive = idx === activeIndex;
              return (
                <button
                  key={repo.nameWithOwner}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  data-idx={idx}
                  className={`search-item${isActive ? " active" : ""}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => choose(repo)}
                >
                  <StarGlyph tone={status} variant={variant} className="search-star-glyph" />
                  <div className="search-item-body">
                    <div className="search-item-head">
                      <span className="search-item-name">{repo.nameWithOwner}</span>
                      {repo.language && <span className="search-item-lang">{repo.language}</span>}
                      {repo.decision === "keep" && <span className="search-item-badge">{t("card.stampKeep")}</span>}
                    </div>
                    {(repo.aiSummary || repo.description) && (
                      <div className="search-item-desc">{repo.aiSummary || repo.description}</div>
                    )}
                  </div>
                  {isActive && <CornerDownLeft size={14} className="search-enter-icon" aria-hidden="true" />}
                </button>
              );
            })
          )}
        </div>
        <div className="search-footer" aria-hidden="true">
          <span><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> {t("search.hintNav")}</span>
          <span><kbd className="kbd">Enter</kbd> {t("search.hintSelect")}</span>
          <span><kbd className="kbd">Esc</kbd> {t("search.hintClose")}</span>
        </div>
      </div>
    </Dialog>
  );
}
