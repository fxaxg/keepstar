export interface PrRecord {
  title: string;
  state: string;
  createdAt: string;
}

export interface IssueRecord {
  title: string;
  state: string;
  createdAt: string;
}

export interface ForkRecord {
  createdAt: string;
  pushedAt: string;
}

export interface RepoRecord {
  nameWithOwner: string;
  owner: string;
  name: string;
  description: string | null;
  url: string;
  language: string | null;
  languageColor: string | null;
  stargazerCount: number;
  createdAt: string;
  pushedAt: string;
  starredAt: string;
  isArchived: boolean;
  ogImageUrl?: string | null;
  archivedAt: string | null;
  licenseSpdx: string | null;
  latestReleaseTag: string | null;
  latestReleaseAt: string | null;
  lastCommitMsg: string | null;
  fork: ForkRecord | null;
  prs: PrRecord[];
  issues: IssueRecord[];
  aiSummary: string | null;
  decision: "keep" | "farewell" | "unstarred" | null;
  decidedAt: string | null;
}

export interface DecisionSignal {
  kind: "danger" | "gold" | "warn" | "alive" | "neutral";
  title: string;
  detail: string;
}

export interface CompanionStar {
  id: string;
  name: string;
}

export interface CardView {
  id: string;
  owner: string;
  name: string;
  lang: string;
  langColor: string;
  stars: string;
  ogImageUrl: string | null;
  starredDuration: string;
  starredExact: string;
  starredYearMonth: string;
  companions: CompanionStar[];
  summaryText: string;
  isAiSummary: boolean;
  signal: DecisionSignal | null;
  footprint: string;
  contextQuote: string;
  lastCommit: string;
  lastRelease: string;
  createdAt: string;
  license: string;
  url: string;
}

export interface FarewellItem {
  id: string;
  owner: string;
  name: string;
  lang: string;
  starredDuration: string;
  url: string;
}

export type AiProviderKind = "openai-compatible" | "anthropic" | "google";

export type AiPresetId =
  | "deepseek"
  | "openai"
  | "anthropic"
  | "google"
  | "openrouter"
  | "custom";

export interface AiProviderProfile {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}

export interface AiConfig {
  presetId?: AiPresetId;
  provider?: AiProviderKind;
  baseUrl: string;
  model: string;
  apiKey: string;
  enableThinking?: boolean;
  profiles?: Partial<Record<AiPresetId, AiProviderProfile>>;
}

export type ConstellationMode = "focus" | "always" | "off";

export type SkyFilter = "active" | "quiet" | "archived" | "unknown" | "own" | "pr" | null;

export interface AudioSettings {
  ambient: boolean;
  ambientVolume: number;
  effects: boolean;
  effectsVolume: number;
}
