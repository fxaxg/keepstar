import type { AiConfig, AiPresetId, AudioSettings, ConstellationMode, RepoRecord } from "../types";

const DB_NAME = "xingliu-web-db";
const DB_VERSION = 1;
const STORE_REPOS = "repos";

const LS_TOKEN = "xingliu_gh_token";
const LS_LOGIN = "xingliu_gh_login";
const LS_ONBOARDED = "xingliu_onboarded";
const LS_AI_CONFIG = "xingliu_ai_config";
const LS_DUST_BRIGHTNESS = "keepstar_dust_brightness";
const LS_AUTO_ADVANCE = "keepstar_auto_advance";
const LS_CONSTELLATION_MODE = "keepstar_constellation_mode";
const LS_AUDIO_SETTINGS = "keepstar_audio_settings";

let connection: Promise<IDBDatabase> | undefined;

function openDb(): Promise<IDBDatabase> {
  return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_REPOS)) {
        db.createObjectStore(STORE_REPOS, { keyPath: "nameWithOwner" });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      db.onclose = () => { connection = undefined; };
      resolve(db);
    };
    req.onerror = () => { connection = undefined; reject(req.error); };
  });
}

// Decisions and AI recaps can finish together. Merge inside one transaction.
async function patchRepo(id: string, patch: Partial<RepoRecord>): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_REPOS, "readwrite");
    const store = tx.objectStore(STORE_REPOS);
    const req = store.get(id);
    req.onsuccess = () => {
      if (req.result) store.put({ ...req.result, ...patch });
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

export const storage = {
  getToken: () => localStorage.getItem(LS_TOKEN),
  setToken: (t: string) => localStorage.setItem(LS_TOKEN, t),
  getLogin: () => localStorage.getItem(LS_LOGIN),
  setLogin: (login: string) => localStorage.setItem(LS_LOGIN, login),
  isOnboarded: () => localStorage.getItem(LS_ONBOARDED) === "1",
  setOnboarded: (v: boolean) => {
    if (v) localStorage.setItem(LS_ONBOARDED, "1");
    else localStorage.removeItem(LS_ONBOARDED);
  },

  getAutoAdvance: () => localStorage.getItem(LS_AUTO_ADVANCE) !== "false",
  setAutoAdvance: (enabled: boolean) => localStorage.setItem(LS_AUTO_ADVANCE, String(enabled)),

  getDustBrightness(): number {
    const saved = localStorage.getItem(LS_DUST_BRIGHTNESS);
    if (saved !== null) {
      const raw = Number(saved);
      if (Number.isFinite(raw) && raw >= 0 && raw <= 1.6) return raw;
    }
    return 1.6;
  },
  setDustBrightness(v: number) {
    localStorage.setItem(LS_DUST_BRIGHTNESS, String(Math.max(0, Math.min(1.6, v))));
  },
  getConstellationMode(): ConstellationMode {
    const raw = localStorage.getItem(LS_CONSTELLATION_MODE);
    if (raw === "focus" || raw === "always" || raw === "off") return raw;
    return "always";
  },
  setConstellationMode(mode: ConstellationMode) {
    localStorage.setItem(LS_CONSTELLATION_MODE, mode);
  },
  getAudioSettings(): AudioSettings {
    try {
      const raw = localStorage.getItem(LS_AUDIO_SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioSettings & { volume?: number }>;
        const legacyVol = Number(parsed.volume);
        const fallbackVol = Number.isFinite(legacyVol) && legacyVol >= 0 && legacyVol <= 1 ? legacyVol : 0.7;
        const aVol = Number(parsed.ambientVolume);
        const eVol = Number(parsed.effectsVolume);
        return {
          ambient: parsed.ambient !== undefined ? Boolean(parsed.ambient) : true,
          ambientVolume: Number.isFinite(aVol) && aVol >= 0 && aVol <= 1 ? aVol : fallbackVol,
          effects: parsed.effects !== undefined ? Boolean(parsed.effects) : true,
          effectsVolume: Number.isFinite(eVol) && eVol >= 0 && eVol <= 1 ? eVol : Math.min(1, fallbackVol + 0.05),
        };
      }
    } catch {
      // ignore
    }
    return { ambient: true, ambientVolume: 0.7, effects: true, effectsVolume: 0.75 };
  },
  setAudioSettings(cfg: AudioSettings) {
    localStorage.setItem(LS_AUDIO_SETTINGS, JSON.stringify({
      ambient: Boolean(cfg.ambient),
      ambientVolume: Math.max(0, Math.min(1, cfg.ambientVolume)),
      effects: Boolean(cfg.effects),
      effectsVolume: Math.max(0, Math.min(1, cfg.effectsVolume)),
    }));
  },

  getAiConfig(): AiConfig {
    try {
      const raw = localStorage.getItem(LS_AI_CONFIG);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AiConfig>;
        const provider =
          parsed.provider === "anthropic" || parsed.provider === "google" || parsed.provider === "openai-compatible"
            ? parsed.provider
            : "openai-compatible";
        const validPresetIds: AiPresetId[] = ["deepseek", "openai", "anthropic", "google", "openrouter", "custom"];
        const presetId =
          parsed.presetId && validPresetIds.includes(parsed.presetId) ? parsed.presetId : undefined;
        return {
          presetId,
          provider,
          baseUrl: parsed.baseUrl ?? "https://api.deepseek.com/v1",
          model: parsed.model ?? "deepseek-chat",
          apiKey: parsed.apiKey || "",
          enableThinking: Boolean(parsed.enableThinking),
          profiles: parsed.profiles && typeof parsed.profiles === "object" ? parsed.profiles : undefined,
        };
      }
    } catch {
      // ignore
    }
    return {
      presetId: "deepseek",
      provider: "openai-compatible",
      baseUrl: "https://api.deepseek.com/v1",
      model: "deepseek-chat",
      apiKey: "",
      enableThinking: false,
    };
  },

  saveAiConfig(cfg: AiConfig) {
    localStorage.setItem(LS_AI_CONFIG, JSON.stringify(cfg));
  },

  isAiConfigured(): boolean {
    const cfg = this.getAiConfig();
    const isLocal = cfg.baseUrl.includes("localhost") || cfg.baseUrl.includes("127.0.0.1");
    return Boolean(cfg.baseUrl.trim() && cfg.model.trim() && (cfg.apiKey.trim() || isLocal));
  },

  async listRepos(): Promise<RepoRecord[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_REPOS, "readonly");
      const req = tx.objectStore(STORE_REPOS).getAll();
      req.onsuccess = () => resolve((req.result as RepoRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
  },

  async syncRepos(incoming: RepoRecord[]): Promise<void> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_REPOS, "readwrite");
      const store = tx.objectStore(STORE_REPOS);
      // 同一事务读取并合并本地决策，避免覆盖并发完成的摘要或留存操作。
      const read = store.getAll();
      read.onsuccess = () => {
        const existing = new Map((read.result as RepoRecord[]).map(r => [r.nameWithOwner, r]));
        const ids = new Set<string>();
        for (const item of incoming) {
          ids.add(item.nameWithOwner);
          const previous = existing.get(item.nameWithOwner);
          const old = previous?.decision === "unstarred" ? undefined : previous;
          store.put({
            ...item,
            aiSummary: old?.aiSummary ?? item.aiSummary ?? null,
            decision: old?.decision ?? item.decision ?? null,
            decidedAt: old?.decidedAt ?? item.decidedAt ?? null,
          });
        }
        for (const repo of existing.values()) {
          if (!ids.has(repo.nameWithOwner) && repo.decision !== "unstarred") {
            store.put({ ...repo, decision: "unstarred" });
          }
        }
      };
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async setDecision(id: string, decision: "keep" | "farewell" | "unstarred" | null): Promise<void> {
    await patchRepo(id, { decision, decidedAt: decision ? new Date().toISOString() : null });
  },

  async saveCover(id: string, ogImageUrl: string | null) {
    await patchRepo(id, { ogImageUrl });
  },

  async saveAiSummary(id: string, summary: string): Promise<void> {
    await patchRepo(id, { aiSummary: summary });
  },

  async resetDecisions(includeFarewell: boolean): Promise<void> {
    const all = await this.listRepos();
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_REPOS, "readwrite");
      const store = tx.objectStore(STORE_REPOS);
      for (const r of all) {
        if (r.decision === "keep" || (includeFarewell && r.decision === "farewell")) {
          store.put({ ...r, decision: null, decidedAt: null });
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async clearAll(): Promise<void> {
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_LOGIN);
    localStorage.removeItem(LS_ONBOARDED);
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_REPOS, "readwrite");
      tx.objectStore(STORE_REPOS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};
