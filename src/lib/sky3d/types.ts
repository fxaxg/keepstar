import type * as THREE from "three";
import type { ConstellationCluster, StarPoint } from "../sky";
import type { ConstellationMode, RepoRecord, SkyFilter } from "../../types";

export const FOV_DEG = 42;
export const SELECTED_STAR_SCALE = 1.48;
export const COMPANION_SCALE = 1.12;
export const DUST_COUNT = 1200;

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
export const FOCUS_MIN_SCALE = 0.6;
export const FOCUS_MAX_SCALE = 2.4;

export interface ProjectedCompanion {
  id: string;
  name: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface HudSnapshot {
  hoveredStar: { id: string; status: string; kept: boolean; x: number; y: number } | null;
  companions: ProjectedCompanion[];
  caption: { text: string; x: number; y: number } | null;
  gaze: number;
  isDefaultView: boolean;
  zoomPercent: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  isPanoramaModified: boolean;
  moonParallax: { x: number; y: number; sink: number };
}

export interface Sky3DSceneData {
  repos: RepoRecord[];
  points: StarPoint[];
  clusters: ConstellationCluster[];
  selectedId?: string;
  hoveredCompanionId?: string;
  login?: string | null;
  dustBrightness: number;
  constellationMode: ConstellationMode;
  filter?: SkyFilter;
  advancing?: boolean;
}

export interface StarVisual {
  index: number;
  repo: RepoRecord;
  status: string;
  basePos: THREE.Vector3;
  baseScale: number;
  tilt: number;
  phase: number;
  isOwn: boolean;
  hasPr: boolean;
  body: THREE.Object3D;
  color: THREE.Color;
  emissive: THREE.Color;
  ringPlane?: THREE.Mesh;
  flareSprite?: THREE.Sprite;
  fireflySprite?: THREE.Sprite;
  fallProgress: number;
  currentOpacity: number;
  spawnDelay: number;
  spawnProgress: number;
}

export const STATUS_STYLE: Record<string, { color: number; emissive: number; glow: string }> = {
  active: { color: 0x9cecff, emissive: 0x2f8be6, glow: "#9eeeff" },
  quiet: { color: 0xffe27a, emissive: 0xd97d1a, glow: "#ffda89" },
  archived: { color: 0xdcc0ff, emissive: 0x7a4cd9, glow: "#d8bbff" },
  unknown: { color: 0xf7f1de, emissive: 0x998e75, glow: "#fdfaea" },
};

export function matchesStarFilter(v: StarVisual, filter?: SkyFilter): boolean {
  if (!filter) return true;
  if (filter === "own") return v.isOwn;
  if (filter === "pr") return v.hasPr;
  return v.status === filter;
}

export function hashUnit(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
