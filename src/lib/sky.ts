export interface StarInput {
  id: string;
  starredAt: string;
  stargazerCount: number;
  isOwn: boolean;
  hasPr: boolean;
  hasBond: boolean;
}

export interface StarPoint {
  x: number;
  y: number;
  size: number;
  hit: number;
  tilt: number;
  clusterId: number;
}

export interface ConstellationEdge {
  a: number;
  b: number;
}

export interface ConstellationCluster {
  id: number;
  memberIndices: number[];
  edges: ConstellationEdge[];
  label: string;
  centerX: number;
  centerY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface SkyLayout {
  points: StarPoint[];
  clusters: ConstellationCluster[];
}

export interface WeeklyGroup {
  id: number;
  members: number[];
  anchorMs: number;
}

const MONTHS_SHORT = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEK_MS = 7 * 86400000;
const MAX_CLUSTER_SIZE = 8;

// Group stars into 7-day constellations (capped at MAX_CLUSTER_SIZE for visual clarity).
export function groupWeeklyConstellations(starredDates: string[]): WeeklyGroup[] {
  const indexed = starredDates.map((d, i) => ({ i, ms: Date.parse(d) }));
  indexed.sort((a, b) => {
    const am = Number.isFinite(a.ms) ? a.ms : -Infinity;
    const bm = Number.isFinite(b.ms) ? b.ms : -Infinity;
    return am - bm || a.i - b.i;
  });

  const groups: WeeklyGroup[] = [];
  for (const item of indexed) {
    const last = groups[groups.length - 1];
    if (
      last &&
      Number.isFinite(item.ms) &&
      Number.isFinite(last.anchorMs) &&
      item.ms - last.anchorMs <= WEEK_MS &&
      last.members.length < MAX_CLUSTER_SIZE
    ) {
      last.members.push(item.i);
    } else {
      groups.push({ id: groups.length, members: [item.i], anchorMs: item.ms });
    }
  }
  return groups;
}

function segmentsIntersect(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number
): boolean {
  const cross = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = cross(cx, cy, dx, dy, ax, ay);
  const d2 = cross(cx, cy, dx, dy, bx, by);
  const d3 = cross(ax, ay, bx, by, cx, cy);
  const d4 = cross(ax, ay, bx, by, dx, dy);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function buildConstellationEdges(
  members: number[],
  points: StarPoint[],
  clusterSeed: number
): ConstellationEdge[] {
  const n = members.length;
  if (n < 2) return [];
  if (n === 2) return [{ a: members[0], b: members[1] }];

  // Prim's MST guarantees a connected, crossing-free constellation skeleton.
  const inTree = new Array<boolean>(n).fill(false);
  const dist = new Array<number>(n).fill(Infinity);
  const parent = new Array<number>(n).fill(-1);
  inTree[0] = true;
  for (let i = 1; i < n; i++) {
    const p0 = points[members[0]];
    const pi = points[members[i]];
    dist[i] = Math.hypot(pi.x - p0.x, pi.y - p0.y);
    parent[i] = 0;
  }

  const edges: ConstellationEdge[] = [];
  const adj: number[][] = Array.from({ length: n }, () => []);
  let maxMstLen = 0;

  for (let step = 1; step < n; step++) {
    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < n; i++) {
      if (!inTree[i] && dist[i] < bestDist) {
        bestDist = dist[i];
        best = i;
      }
    }
    if (best === -1) break;
    inTree[best] = true;
    const u = parent[best];
    edges.push({ a: members[u], b: members[best] });
    adj[u].push(best);
    adj[best].push(u);
    if (bestDist > maxMstLen) maxMstLen = bestDist;

    const pb = points[members[best]];
    for (let i = 0; i < n; i++) {
      if (inTree[i]) continue;
      const pi = points[members[i]];
      const d = Math.hypot(pi.x - pb.x, pi.y - pb.y);
      if (d < dist[i]) {
        dist[i] = d;
        parent[i] = best;
      }
    }
  }

  // Optionally close one graceful non-crossing loop (like a dipper bowl or crown) for 4+ stars.
  if (n >= 4 && clusterSeed % 5 !== 0) {
    const treeDist = (start: number, target: number) => {
      const q: Array<[number, number]> = [[start, 0]];
      const seen = new Set<number>([start]);
      while (q.length) {
        const [cur, d] = q.shift()!;
        if (cur === target) return d;
        for (const nxt of adj[cur]) {
          if (!seen.has(nxt)) {
            seen.add(nxt);
            q.push([nxt, d + 1]);
          }
        }
      }
      return Infinity;
    };

    let bestLoop: { u: number; v: number; len: number } | null = null;
    for (let u = 0; u < n; u++) {
      for (let v = u + 1; v < n; v++) {
        if (adj[u].includes(v)) continue;
        const hop = treeDist(u, v);
        if (hop < 3 || hop > 5) continue;
        const pu = points[members[u]];
        const pv = points[members[v]];
        const len = Math.hypot(pu.x - pv.x, pu.y - pv.y);
        if (len > maxMstLen * 1.28) continue;

        let crosses = false;
        for (const e of edges) {
          if (e.a === members[u] || e.a === members[v] || e.b === members[u] || e.b === members[v]) continue;
          const pa = points[e.a];
          const pb = points[e.b];
          if (segmentsIntersect(pu.x, pu.y, pv.x, pv.y, pa.x, pa.y, pb.x, pb.y)) {
            crosses = true;
            break;
          }
        }
        if (crosses) continue;
        if (!bestLoop || len < bestLoop.len) {
          bestLoop = { u, v, len };
        }
      }
    }
    if (bestLoop) {
      edges.push({ a: members[bestLoop.u], b: members[bestLoop.v] });
    }
  }

  return edges;
}

function formatClusterLabel(starredMs: number): string {
  if (!Number.isFinite(starredMs)) return "";
  const d = new Date(starredMs);
  return `${d.getFullYear()} · ${MONTHS_SHORT[d.getMonth()]}`;
}

// Compute star magnitude (0..1) from personal bond + logarithmic repository scale.
function computeMagnitude(input: StarInput, jitter: number): number {
  const starScale = Math.min(1, Math.log10(Math.max(10, input.stargazerCount + 10)) / 5.2);
  let mag = starScale * .62 + jitter * .12;
  if (input.isOwn) {
    mag = Math.max(mag + .34, .88);
  } else if (input.hasPr) {
    mag = Math.max(mag + .26, .74);
  } else if (input.hasBond) {
    mag += .14;
  }
  return Math.max(.08, Math.min(1, mag));
}

// Seeded sampling keeps the sky still while choices and translations change.
// Stars starred within the same week gather into local Stellarium-like constellations.
export function layoutStars(
  inputs: StarInput[],
  width: number,
  height: number,
  guest = false
): SkyLayout {
  const count = inputs.length;
  if (!count || !width || !height) return { points: [], clusters: [] };

  const mobile = width <= 720;
  const top = mobile ? 59 : 68;
  const titleY = height * (height <= 680 ? .36 : mobile ? .37 : .34);
  const titleW = mobile ? Math.min(width * .52, 250) : Math.min(width * .278, 475);
  // Keep the demo constellations in place when the landing title gives way to review.
  const titleH = guest ? Math.min(mobile ? 162 : 192, height * .18)
    : mobile ? Math.min(85, height * .14) : Math.min(142, height * .163);
  const catW = mobile ? Math.min(123, Math.max(75, height * .12)) : Math.min(165, height * .15);
  const binSize = Math.min(80, Math.sqrt(width * height * .22 / count));
  const columns = Math.ceil(width / binSize);
  const bins = new Map<number, StarPoint[]>();

  let seed = 7321;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const maxSize = Math.min(mobile ? 26 : 36, Math.max(16, binSize * (guest && mobile ? .72 : .92)));
  const minSize = mobile ? 6.5 : 8;

  const rawGroups = groupWeeklyConstellations(inputs.map(r => r.starredAt));

  // Place larger constellations first so they claim open regions of the sky cleanly.
  const orderedGroups = [...rawGroups].sort((a, b) => b.members.length - a.members.length || a.id - b.id);

  const isLegal = (x: number, y: number, pad: number, soft: boolean): boolean => {
    if (x < pad || x > width - pad || y < top + pad || y > height * .82 - pad) return false;
    const dx = Math.abs(x - width / 2);
    const edge = height * ((mobile ? .71 : .69) + (mobile ? .22 : .52) * (dx / width) ** 2);
    if (y > edge - pad - (soft ? random() * 14 : 0)) return false;
    const distance = Math.hypot(dx / (titleW + pad), (y - titleY) / (titleH + pad));
    if (distance < 1 + (soft ? random() * .32 : .06)) return false;
    if (Math.abs(y - titleY) < titleH && dx < Math.min(width * .48, 213) + pad) return false;
    if (Math.hypot(dx / (catW + pad), (y - height * .735) / (height * .165 + pad)) < 1 + (soft ? random() * .22 : .04)) {
      return false;
    }
    return true;
  };

  const isCrowded = (x: number, y: number, hit: number): boolean => {
    const col = Math.floor(x / binSize);
    const row = Math.floor(y / binSize);
    for (let c = Math.max(0, col - 1); c <= Math.min(columns - 1, col + 1); c++) {
      for (let r = row - 1; r <= row + 1; r++) {
        const neighbors = bins.get(c + r * columns);
        if (neighbors?.some(p => Math.hypot(p.x - x, p.y - y) < (p.hit + hit) * .5)) {
          return true;
        }
      }
    }
    return false;
  };

  const insertPoint = (pt: StarPoint) => {
    const col = Math.floor(pt.x / binSize);
    const row = Math.floor(pt.y / binSize);
    const key = col + row * columns;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key)!.push(pt);
  };

  const sampleGlobal = (size: number, mag: number, clusterId: number): StarPoint => {
    const pad = size / 2 + 4;
    for (let attempt = 0; ; attempt++) {
      const x = pad + random() * (width - 2 * pad);
      const y = top + pad + random() * (height * .82 - top - pad);
      if (!isLegal(x, y, pad, attempt < 180)) continue;
      const hit = Math.min(44, Math.max(size + 8, binSize * (.68 + .3 * mag))) * (attempt > 60 ? .64 : 1);
      if (isCrowded(x, y, hit) && attempt < 240) continue;
      const pt: StarPoint = { x, y, size, hit, tilt: random() * 28 - 14, clusterId };
      insertPoint(pt);
      return pt;
    }
  };

  const points: StarPoint[] = new Array(count);
  const clusters: ConstellationCluster[] = new Array(rawGroups.length);

  // Target step distance between stars inside the same constellation.
  const baseStep = Math.max(mobile ? 32 : 46, Math.min(mobile ? 70 : 98, binSize * 1.48));

  for (const group of orderedGroups) {
    const placed: StarPoint[] = [];

    for (let k = 0; k < group.members.length; k++) {
      const repoIdx = group.members[k];
      const mag = computeMagnitude(inputs[repoIdx], random());
      const size = minSize + (maxSize - minSize) * (mag ** 1.15);
      const pad = size / 2 + 4;
      const hit = Math.min(44, Math.max(size + 8, binSize * (.66 + .3 * mag)));

      let pt: StarPoint | null = null;
      if (k === 0) {
        pt = sampleGlobal(size, mag, group.id);
      } else {
        for (let attempt = 0; attempt < 90; attempt++) {
          const base = placed[attempt % placed.length];
          const angle = random() * Math.PI * 2;
          const expand = 1 + Math.floor(attempt / 24) * .45;
          const radius = baseStep * (.65 + random() * .75) * expand;
          const x = base.x + Math.cos(angle) * radius;
          const y = base.y + Math.sin(angle) * radius;
          if (!isLegal(x, y, pad, false)) continue;
          const relaxedHit = attempt > 45 ? hit * .68 : hit;
          if (isCrowded(x, y, relaxedHit)) continue;
          pt = { x, y, size, hit: relaxedHit, tilt: random() * 28 - 14, clusterId: group.id };
          insertPoint(pt);
          break;
        }
        if (!pt) {
          pt = sampleGlobal(size, mag, group.id);
        }
      }

      points[repoIdx] = pt;
      placed.push(pt);
    }

    const edges = buildConstellationEdges(group.members, points, group.id * 31 + group.members.length);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let sumX = 0;
    let sumY = 0;
    for (const idx of group.members) {
      const p = points[idx];
      sumX += p.x;
      sumY += p.y;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    clusters[group.id] = {
      id: group.id,
      memberIndices: group.members,
      edges,
      label: group.members.length >= 2 ? formatClusterLabel(group.anchorMs) : "",
      centerX: sumX / group.members.length,
      centerY: sumY / group.members.length,
      minX,
      maxX,
      minY,
      maxY,
    };
  }

  return { points, clusters };
}
