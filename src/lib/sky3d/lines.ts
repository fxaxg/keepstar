import * as THREE from "three";
import { matchesStarFilter, type Sky3DSceneData, type StarVisual } from "./types";

export class ConstellationLinesLayer {
  public readonly root = new THREE.Group();
  private ambient: THREE.LineSegments | null = null;
  private active: THREE.LineSegments | null = null;
  private highlight: THREE.LineSegments | null = null;

  public rebuild(
    data: Sky3DSceneData,
    visuals: StarVisual[],
    indexById: Map<string, number>,
    hoveredIndex?: number
  ) {
    this.clear();
    const { clusters, repos, constellationMode, selectedId, hoveredCompanionId } = data;
    if (constellationMode === "off" || !visuals.length) return;

    const focusIdx = selectedId ? indexById.get(selectedId) : hoveredIndex;
    const focusPoint = focusIdx != null ? data.points[focusIdx] : undefined;
    const activeCluster = focusPoint ? clusters[focusPoint.clusterId] : undefined;

    const ambientPos: number[] = [];
    const activePos: number[] = [];
    const highlightPos: number[] = [];

    for (const c of clusters) {
      const isCurrentCluster = activeCluster && c.id === activeCluster.id;
      if (!isCurrentCluster && constellationMode !== "always") continue;
      for (const e of c.edges) {
        const ra = repos[e.a];
        const rb = repos[e.b];
        const va = visuals[e.a];
        const vb = visuals[e.b];
        if (!ra || !rb || !va || !vb) continue;
        if (
          ra.decision === "unstarred" ||
          rb.decision === "unstarred" ||
          ra.decision === "farewell" ||
          rb.decision === "farewell"
        ) {
          continue;
        }
        if (!selectedId && data.filter && (!matchesStarFilter(va, data.filter) || !matchesStarFilter(vb, data.filter))) {
          continue;
        }
        if (!selectedId && isCurrentCluster && (ra.decision || rb.decision)) continue;

        const pa = va.basePos;
        const pb = vb.basePos;
        if (isCurrentCluster) {
          const isHighlight =
            hoveredCompanionId &&
            (ra.nameWithOwner === hoveredCompanionId || rb.nameWithOwner === hoveredCompanionId);
          const targetArr = isHighlight ? highlightPos : activePos;
          targetArr.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
        } else {
          ambientPos.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
        }
      }
    }

    if (ambientPos.length) {
      this.ambient = this.makeSegments(ambientPos, 0xcde0ff, selectedId ? 0.1 : 0.26);
      this.root.add(this.ambient);
    }
    if (activePos.length) {
      this.active = this.makeSegments(activePos, 0xd9e8ff, selectedId ? 0.72 : 0.62);
      this.root.add(this.active);
    }
    if (highlightPos.length) {
      this.highlight = this.makeSegments(highlightPos, 0xffe89e, 0.96);
      this.root.add(this.highlight);
    }
  }

  private makeSegments(positions: number[], color: number, opacity: number): THREE.LineSegments {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    return new THREE.LineSegments(geo, mat);
  }

  public clear() {
    for (const line of [this.ambient, this.active, this.highlight]) {
      if (!line) continue;
      this.root.remove(line);
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    this.ambient = null;
    this.active = null;
    this.highlight = null;
  }
}
