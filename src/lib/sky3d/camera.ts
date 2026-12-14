import * as THREE from "three";
import {
  COMPANION_SCALE,
  FOCUS_MAX_SCALE,
  FOCUS_MIN_SCALE,
  FOV_DEG,
  MAX_ZOOM,
  MIN_ZOOM,
  SELECTED_STAR_SCALE,
  type Sky3DSceneData,
  type StarVisual,
} from "./types";

export class SkyCameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public width = 1;
  public height = 1;
  public baseCamZ = 900;

  public panZoom = 1;
  private panTargetX = 0;
  private panTargetY = 0;

  public focusScale = 1;
  public focusOrbitYaw = 0;
  public focusOrbitPitch = 0;

  private curPos = new THREE.Vector3(0, 0, 900);
  private curLookAt = new THREE.Vector3(0, 0, 0);
  private desiredPos = new THREE.Vector3(0, 0, 900);
  private desiredLookAt = new THREE.Vector3(0, 0, 0);

  constructor() {
    this.camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 10, 4000);
  }

  public initAtRest() {
    this.curPos.set(0, 0, this.baseCamZ);
    this.desiredPos.copy(this.curPos);
  }

  public resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.baseCamZ = (height * 0.5) / Math.tan(THREE.MathUtils.degToRad(FOV_DEG * 0.5));
    this.clampPanorama();
  }

  public clampPanorama() {
    this.panZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.panZoom));
    if (this.panZoom <= 1.001) {
      this.panZoom = 1;
      this.panTargetX = 0;
      this.panTargetY = 0;
    } else {
      const maxPanX = this.width * 0.5 * (1 - 1 / this.panZoom);
      const maxPanY = this.height * 0.5 * (1 - 1 / this.panZoom);
      this.panTargetX = Math.max(-maxPanX, Math.min(maxPanX, this.panTargetX));
      this.panTargetY = Math.max(-maxPanY, Math.min(maxPanY, this.panTargetY));
    }
  }

  public resetFocus() {
    this.focusScale = 1;
    this.focusOrbitYaw = 0;
    this.focusOrbitPitch = 0;
  }

  public resetView(hasSelection: boolean) {
    if (hasSelection) {
      this.resetFocus();
    } else {
      this.panZoom = 1;
      this.panTargetX = 0;
      this.panTargetY = 0;
    }
  }

  public zoomAtScreen(factor: number, screenX: number, screenY: number, hasSelection: boolean) {
    if (hasSelection) {
      this.focusScale = Math.max(FOCUS_MIN_SCALE, Math.min(FOCUS_MAX_SCALE, this.focusScale * factor));
      return;
    }
    const oldZoom = this.panZoom;
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, oldZoom * factor));
    if (nextZoom <= 1.001) {
      this.panZoom = 1;
      this.panTargetX = 0;
      this.panTargetY = 0;
      return;
    }
    const dxFromCenter = screenX - this.width * 0.5;
    const dyFromCenter = -(screenY - this.height * 0.5);
    const worldX = this.panTargetX + dxFromCenter / oldZoom;
    const worldY = this.panTargetY + dyFromCenter / oldZoom;
    this.panZoom = nextZoom;
    this.panTargetX = worldX - dxFromCenter / nextZoom;
    this.panTargetY = worldY - dyFromCenter / nextZoom;
    this.clampPanorama();
  }

  public dragBy(dx: number, dy: number, hasSelection: boolean): boolean {
    if (hasSelection) {
      this.focusOrbitYaw = Math.max(-0.9, Math.min(0.9, this.focusOrbitYaw - dx * 0.0055));
      this.focusOrbitPitch = Math.max(-0.55, Math.min(0.55, this.focusOrbitPitch + dy * 0.0045));
      return true;
    }
    if (this.panZoom > 1.01) {
      this.panTargetX -= dx / this.panZoom;
      this.panTargetY += dy / this.panZoom;
      this.clampPanorama();
      return true;
    }
    return false;
  }

  public step(params: {
    dt: number;
    data: Sky3DSceneData;
    visuals: StarVisual[];
    selIdx?: number;
    pointerNdc: THREE.Vector2;
    pointerInside: boolean;
    reducedMotion: boolean;
    focusLight: THREE.PointLight;
  }) {
    const { dt, data, visuals, selIdx, pointerNdc, pointerInside, reducedMotion, focusLight } = params;
    const selVis = selIdx != null ? visuals[selIdx] : undefined;

    if (selVis) {
      const isDesktopSplit = this.width > 960;
      const selPoint = data.points[selIdx!];
      const cluster = selPoint ? data.clusters[selPoint.clusterId] : undefined;

      const members: StarVisual[] = [selVis];
      if (cluster && cluster.memberIndices.length > 1) {
        for (const m of cluster.memberIndices) {
          if (m === selIdx) continue;
          const mv = visuals[m];
          if (mv && mv.repo.decision !== "unstarred" && mv.repo.decision !== "farewell") {
            members.push(mv);
          }
        }
      }

      const lookTarget = new THREE.Vector3();
      let dist = 300;

      if (isDesktopSplit) {
        const framing = this.computeDesktopFraming(selVis, members);
        dist = framing.dist / this.focusScale;
        const unitsPerPixel = dist / this.baseCamZ;
        lookTarget.set(
          framing.anchor.x - (framing.screenX - this.width * 0.5) * unitsPerPixel,
          framing.anchor.y + (framing.screenY - this.height * 0.5) * unitsPerPixel,
          framing.anchor.z
        );
      } else {
        // 窄屏把星星放在卡片上方，矮屏则借用返回按钮与进度之间的空位。
        const center = selVis.basePos;
        let maxRadius = 70;
        for (const mv of members) {
          maxRadius = Math.max(maxRadius, center.distanceTo(mv.basePos));
        }
        const compact = this.height < 800;
        const shortPhone = this.width <= 720 && this.height <= 740;
        const offsetX = compact && this.width <= 560 ? this.width * 0.1 : 0;
        const targetY = shortPhone ? 74 : compact ? 84 : 100;
        const radiusLimit = shortPhone ? 16 : compact ? 22 : 36;
        const baseFocusDist = Math.min(540, maxRadius * 2.45 + 155);
        const minDist = selVis.baseScale * SELECTED_STAR_SCALE * this.baseCamZ / radiusLimit;
        dist = Math.max(baseFocusDist, minDist) / this.focusScale;
        const unitsPerPixel = dist / this.baseCamZ;
        lookTarget.set(
          center.x + offsetX * unitsPerPixel,
          center.y + (targetY - this.height * 0.5) * unitsPerPixel,
          center.z
        );
      }

      const offset = new THREE.Vector3(
        Math.sin(this.focusOrbitYaw) * Math.cos(this.focusOrbitPitch) * dist,
        Math.sin(this.focusOrbitPitch) * dist,
        Math.cos(this.focusOrbitYaw) * Math.cos(this.focusOrbitPitch) * dist
      );
      this.desiredLookAt.copy(lookTarget);
      this.desiredPos.copy(lookTarget).add(offset);
      focusLight.position.set(selVis.basePos.x, selVis.basePos.y + 18, selVis.basePos.z + 60);
      focusLight.intensity = 2.4;
    } else {
      focusLight.intensity = 0;
      const dist = this.baseCamZ / this.panZoom;
      const yaw = pointerInside && !reducedMotion ? -pointerNdc.x * 0.024 : 0;
      const pitch = pointerInside && !reducedMotion ? pointerNdc.y * 0.016 : 0;
      this.desiredLookAt.set(this.panTargetX, this.panTargetY, 0);
      this.desiredPos.set(
        this.panTargetX + Math.sin(yaw) * Math.cos(pitch) * dist,
        this.panTargetY + Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      );
    }

    const smooth = reducedMotion ? 1 : 1 - Math.exp(-(data.advancing ? 9 : 6.2) * dt);
    this.curPos.lerp(this.desiredPos, smooth);
    this.curLookAt.lerp(this.desiredLookAt, smooth);
    this.camera.position.copy(this.curPos);
    this.camera.lookAt(this.curLookAt);
  }

  private computeDesktopFraming(selVis: StarVisual, members: StarVisual[]) {
    // 与 review.css 卡片左边缘及 sky.css 月亮高度对齐，划定左侧安全舞台矩形。
    const cardWidth = Math.min(462, this.width * 0.44);
    const cardLeft = Math.min(this.width * 0.5 + 56, this.width * 0.92 - cardWidth);
    const safeLeft = Math.max(40, this.width * 0.04);
    const safeRight = Math.max(safeLeft + 160, cardLeft - 36);
    const safeTop = Math.max(76, this.height * 0.09);
    const safeBottom = Math.max(safeTop + 160, this.height * 0.69 - 28);
    const safeW = safeRight - safeLeft;
    const safeH = safeBottom - safeTop;

    const minSingleDist = Math.max(
      260,
      (selVis.baseScale * SELECTED_STAR_SCALE * this.baseCamZ) / 110
    );
    const maxFocusDist = Math.max(minSingleDist, this.baseCamZ * 0.82);

    const visualRadius = (mv: StarVisual) =>
      mv.baseScale * (mv === selVis ? SELECTED_STAR_SCALE : COMPANION_SCALE) * 1.25;

    // Pass 1: 世界空间包围盒初估中心与焦距
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const mv of members) {
      const r = visualRadius(mv);
      minX = Math.min(minX, mv.basePos.x - r);
      maxX = Math.max(maxX, mv.basePos.x + r);
      minY = Math.min(minY, mv.basePos.y - r);
      maxY = Math.max(maxY, mv.basePos.y + r);
      minZ = Math.min(minZ, mv.basePos.z);
      maxZ = Math.max(maxZ, mv.basePos.z);
    }

    let cx = (minX + maxX) * 0.5;
    let cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const estFitDist = Math.max(
      ((maxX - minX) * this.baseCamZ) / safeW,
      ((maxY - minY) * this.baseCamZ) / safeH
    );
    const estDist = THREE.MathUtils.clamp(Math.max(estFitDist, minSingleDist), minSingleDist, maxFocusDist);

    // Pass 2: 按各星实际深度修正透视投影包络
    let pMinX = Infinity;
    let pMaxX = -Infinity;
    let pMinY = Infinity;
    let pMaxY = -Infinity;
    for (const mv of members) {
      const r = visualRadius(mv);
      const k = estDist / Math.max(40, estDist - (mv.basePos.z - cz));
      pMinX = Math.min(pMinX, (mv.basePos.x - cx - r) * k);
      pMaxX = Math.max(pMaxX, (mv.basePos.x - cx + r) * k);
      pMinY = Math.min(pMinY, (mv.basePos.y - cy - r) * k);
      pMaxY = Math.max(pMaxY, (mv.basePos.y - cy + r) * k);
    }

    cx += (pMinX + pMaxX) * 0.5;
    cy += (pMinY + pMaxY) * 0.5;
    const spanW = pMaxX - pMinX;
    const spanH = pMaxY - pMinY;
    const fitDist = Math.max((spanW * this.baseCamZ) / safeW, (spanH * this.baseCamZ) / safeH);
    const dist = THREE.MathUtils.clamp(Math.max(fitDist, minSingleDist), minSingleDist, maxFocusDist);

    const pxPerUnit = this.baseCamZ / dist;
    const halfWpx = spanW * 0.5 * pxPerUnit;
    const halfHpx = spanH * 0.5 * pxPerUnit;

    const idealScreenX = this.width * 0.5 - THREE.MathUtils.clamp(this.width * 0.13, 170, 220);
    const idealScreenY = this.height * 0.42;

    let screenX: number;
    let screenY: number;
    let anchorX = cx;
    let anchorY = cy;

    if (halfWpx * 2 <= safeW) {
      screenX = THREE.MathUtils.clamp(idealScreenX, safeLeft + halfWpx, safeRight - halfWpx);
    } else {
      // 超宽星座触发拉远上限时，优先保住主星在安全区内
      anchorX = selVis.basePos.x;
      const selRpx = visualRadius(selVis) * pxPerUnit;
      screenX = THREE.MathUtils.clamp(idealScreenX, safeLeft + selRpx, safeRight - selRpx);
    }

    if (halfHpx * 2 <= safeH) {
      screenY = THREE.MathUtils.clamp(idealScreenY, safeTop + halfHpx, safeBottom - halfHpx);
    } else {
      anchorY = selVis.basePos.y;
      const selRpx = visualRadius(selVis) * pxPerUnit;
      screenY = THREE.MathUtils.clamp(idealScreenY, safeTop + selRpx, safeBottom - selRpx);
    }

    return {
      anchor: new THREE.Vector3(anchorX, anchorY, cz),
      dist,
      screenX,
      screenY,
    };
  }
}
