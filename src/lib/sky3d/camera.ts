import * as THREE from "three";
import {
  FOCUS_MAX_SCALE,
  FOCUS_MIN_SCALE,
  FOV_DEG,
  MAX_ZOOM,
  MIN_ZOOM,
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
            }
          }
        }
      }

      const baseFocusDist = Math.max(210, Math.min(540, maxRadius * 2.45 + 155));
      const dist = baseFocusDist / this.focusScale;
      const visibleHeightAtDist = 2 * dist * Math.tan(THREE.MathUtils.degToRad(FOV_DEG * 0.5));
      const visibleWidthAtDist = visibleHeightAtDist * (this.width / Math.max(1, this.height));
      const shiftX = isDesktopSplit ? visibleWidthAtDist * 0.19 : 0;
      const shiftY = isDesktopSplit ? -visibleHeightAtDist * 0.08 : -visibleHeightAtDist * 0.27;

      const lookTarget = new THREE.Vector3(center.x + shiftX, center.y + shiftY, center.z);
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
