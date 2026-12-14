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

      const center = selVis.basePos.clone();
      let maxRadius = 70;
      let rightExtent = 0;
      if (cluster && cluster.memberIndices.length > 1) {
        const cAvg = new THREE.Vector3();
        let count = 0;
        for (const m of cluster.memberIndices) {
          const mv = visuals[m];
          if (mv && mv.repo.decision !== "unstarred" && mv.repo.decision !== "farewell") {
            cAvg.add(mv.basePos);
            count++;
          }
        }
        if (count > 0) {
          cAvg.divideScalar(count);
          if (isDesktopSplit) center.lerp(cAvg, 0.32);
          for (const m of cluster.memberIndices) {
            const mv = visuals[m];
            if (mv && mv.repo.decision !== "unstarred" && mv.repo.decision !== "farewell") {
              maxRadius = Math.max(maxRadius, center.distanceTo(mv.basePos));
              rightExtent = Math.max(rightExtent, mv.basePos.x - center.x + mv.baseScale * COMPANION_SCALE);
            }
          }
        }
      }

      let offsetX = 0;
      let targetY = this.height * 0.42;
      let radiusLimit = 110;
      let baseFocusDist = Math.min(540, maxRadius * 2.45 + 155);
      if (isDesktopSplit) {
        // 卡片和星星共用视口中线。较宽的星座稍微拉远镜头，为右侧伴星留出空间。
        const preferred = THREE.MathUtils.clamp(this.width * 0.13, 170, 220);
        const groupDist = rightExtent * this.baseCamZ / (preferred + 70);
        baseFocusDist = Math.max(baseFocusDist, Math.min(groupDist, baseFocusDist * 1.3));
        const groupWidth = rightExtent * this.baseCamZ / baseFocusDist;
        offsetX = Math.max(preferred, Math.min(groupWidth + 32, this.width * 0.28));
      } else {
        // 窄屏把星星放在卡片上方，矮屏则借用返回按钮与进度之间的空位。
        const compact = this.height < 800;
        const shortPhone = this.width <= 720 && this.height <= 740;
        if (compact && this.width <= 560) offsetX = this.width * 0.1;
        targetY = shortPhone ? 74 : compact ? 84 : 100;
        radiusLimit = shortPhone ? 16 : compact ? 22 : 36;
      }
      const minDist = selVis.baseScale * SELECTED_STAR_SCALE * this.baseCamZ / radiusLimit;
      const dist = Math.max(baseFocusDist, minDist) / this.focusScale;
      const unitsPerPixel = dist / this.baseCamZ;

      const lookTarget = new THREE.Vector3(
        center.x + offsetX * unitsPerPixel,
        center.y + (targetY - this.height * 0.5) * unitsPerPixel,
        center.z
      );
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
}
