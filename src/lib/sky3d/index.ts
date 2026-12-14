import * as THREE from "three";
import {
  createDashedOrbitTexture,
  createDustField,
  createFlareTexture,
  createGlowTexture,
  createRoundedStarGeometry,
  createSaturnRingTexture,
  type DustUniforms,
} from "./assets";
import { SkyCameraRig } from "./camera";
import { ConstellationLinesLayer } from "./lines";
import { StarFieldLayer } from "./stars";
import {
  FOCUS_MAX_SCALE,
  FOCUS_MIN_SCALE,
  matchesStarFilter,
  MAX_ZOOM,
  MIN_ZOOM,
  type HudSnapshot,
  type ProjectedCompanion,
  type Sky3DSceneData,
} from "./types";

export { FOCUS_MAX_SCALE, FOCUS_MIN_SCALE, MAX_ZOOM, MIN_ZOOM };
export type { HudSnapshot, ProjectedCompanion, Sky3DSceneData };

export class Sky3DEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private rig = new SkyCameraRig();
  private stars: StarFieldLayer;
  private lines = new ConstellationLinesLayer();

  private starGeometry: THREE.ExtrudeGeometry;
  private planeGeometry: THREE.PlaneGeometry;
  private glowTexture: THREE.CanvasTexture;
  private flareTexture: THREE.CanvasTexture;
  private saturnRingTexture: THREE.CanvasTexture;
  private dashedOrbitTexture: THREE.CanvasTexture;

  private dustPoints: THREE.Points;
  private dustUniforms: DustUniforms;
  private focusLight: THREE.PointLight;
  private burstSprite: THREE.Sprite;
  private burstAge = 10;

  private indexById = new Map<string, number>();
  private data: Sky3DSceneData = {
    repos: [],
    points: [],
    clusters: [],
    dustBrightness: 1.6,
    constellationMode: "always",
  };

  private pointerNdc = new THREE.Vector2(0, 0);
  private pointerInside = false;
  private hoveredIndex: number | undefined;
  private raycaster = new THREE.Raycaster();
  private hitMesh: THREE.Mesh;
  private motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private lastInteraction = 0;
  private pendingPointer?: { x: number; y: number };
  private wake = () => { this.lastInteraction = performance.now(); };

  private rafId = 0;
  private lastTime = 0;
  private lastHudPush = 0;
  private lastSelectedId: string | undefined;
  private disposed = false;

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onHoverCompanionChange: (id: string | undefined) => void;

  constructor(
    container: HTMLElement,
    callbacks: {
      onHudUpdate: (hud: HudSnapshot) => void;
      onHoverCompanionChange: (id: string | undefined) => void;
    }
  ) {
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onHoverCompanionChange = callbacks.onHoverCompanionChange;
    this.motion.addEventListener("change", this.wake);
    document.addEventListener("visibilitychange", this.wake);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.domElement.className = "sky3d-canvas";
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0x9cb8ec, 0.95));
    const keyLight = new THREE.DirectionalLight(0xfff1d4, 2.25);
    keyLight.position.set(260, 340, 480);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7cc8ff, 1.15);
    rimLight.position.set(-320, -180, -240);
    this.scene.add(rimLight);

    this.focusLight = new THREE.PointLight(0xffe7aa, 0, 260, 1.5);
    this.scene.add(this.focusLight);

    this.starGeometry = createRoundedStarGeometry();
    this.hitMesh = new THREE.Mesh(this.starGeometry);
    this.planeGeometry = new THREE.PlaneGeometry(1, 1);
    this.glowTexture = createGlowTexture();
    this.flareTexture = createFlareTexture();
    this.saturnRingTexture = createSaturnRingTexture();
    this.dashedOrbitTexture = createDashedOrbitTexture();

    this.stars = new StarFieldLayer({
      starGeometry: this.starGeometry,
      planeGeometry: this.planeGeometry,
      glowTexture: this.glowTexture,
      flareTexture: this.flareTexture,
      saturnRingTexture: this.saturnRingTexture,
      dashedOrbitTexture: this.dashedOrbitTexture,
    });

    this.burstSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: 0xfff5cc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.burstSprite.renderOrder = 5;
    this.burstSprite.visible = false;
    this.scene.add(this.burstSprite);

    this.dustUniforms = {
      uTime: { value: 0 },
      uBrightness: { value: 1.6 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    };
    this.dustPoints = createDustField(this.dustUniforms);
    this.scene.add(this.dustPoints);
    this.scene.add(this.lines.root);
    this.scene.add(this.stars.root);

    this.resize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.rig.initAtRest();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public resize(width: number, height: number) {
    if (!width || !height) return;
    this.wake();
    const pixelBudget = Math.max(1, Math.sqrt(5_000_000 / (width * height)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2, pixelBudget);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.dustUniforms.uPixelRatio.value = dpr;
    this.rig.resize(width, height);
  }

  public updateData(next: Sky3DSceneData) {
    this.wake();
    const prev = this.data;
    const prevSelected = this.lastSelectedId;
    this.data = next;
    this.dustUniforms.uBrightness.value = next.dustBrightness;

    const rebuild = next.points !== prev.points || next.login !== prev.login;
    if (rebuild) {
      this.indexById.clear();
      next.repos.forEach((r, i) => this.indexById.set(r.nameWithOwner, i));
      this.hoveredIndex = undefined;
      this.stars.rebuild(next, this.rig.width, this.rig.height, this.rig.baseCamZ);
    } else if (prev.repos !== next.repos) {
      this.stars.syncDecisions(next.repos);
    }

    if (next.selectedId !== prevSelected) {
      this.lastSelectedId = next.selectedId;
      this.rig.resetFocus();
      if (next.selectedId) {
        const idx = this.indexById.get(next.selectedId);
        if (idx != null && this.stars.visuals[idx]) {
          this.burstSprite.position.copy(this.stars.visuals[idx].basePos);
          this.burstSprite.visible = true;
          this.burstAge = 0;
        }
      }
    }

    if (rebuild || prev.repos !== next.repos || next.selectedId !== prevSelected ||
        prev.filter !== next.filter || prev.constellationMode !== next.constellationMode ||
        prev.hoveredCompanionId !== next.hoveredCompanionId) {
      this.lines.rebuild(this.data, this.stars.visuals, this.indexById, this.hoveredIndex);
    }
    this.pushHud(true);
  }

  public zoomAtScreen(factor: number, screenX: number, screenY: number) {
    this.wake();
    this.rig.zoomAtScreen(factor, screenX, screenY, Boolean(this.data.selectedId));
    this.pushHud(true);
  }

  public zoomStep(direction: 1 | -1) {
    const factor = direction > 0 ? 1.35 : 1 / 1.35;
    this.zoomAtScreen(factor, this.rig.width * 0.5, this.rig.height * 0.5);
  }

  public resetView() {
    this.wake();
    this.rig.resetView(Boolean(this.data.selectedId));
    this.pushHud(true);
  }

  public dragBy(dx: number, dy: number) {
    this.wake();
    if (this.rig.dragBy(dx, dy, Boolean(this.data.selectedId))) {
      this.pushHud(true);
    }
  }

  public setPointer(clientX: number, clientY: number, inside: boolean) {
    this.wake();
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    this.pointerInside = inside;
    if (rect.width > 0 && rect.height > 0) {
      this.pointerNdc.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
    }

    this.pendingPointer = inside ? { x, y } : undefined;
    if (!inside) {
      if (this.hoveredIndex !== undefined) {
        this.hoveredIndex = undefined;
        this.lines.rebuild(this.data, this.stars.visuals, this.indexById, this.hoveredIndex);
        this.pushHud(true);
      }
      if (this.data.selectedId) this.onHoverCompanionChange(undefined);
    }
  }

  private updateHover(x: number, y: number) {
    const picked = this.pickStarAt(x, y);
    if (this.data.selectedId) {
      const selIdx = this.indexById.get(this.data.selectedId);
      const selPoint = selIdx != null ? this.data.points[selIdx] : undefined;
      const cluster = selPoint ? this.data.clusters[selPoint.clusterId] : undefined;
      if (picked != null && picked !== selIdx && cluster?.memberIndices.includes(picked)) {
        this.onHoverCompanionChange(this.data.repos[picked]?.nameWithOwner);
      } else {
        this.onHoverCompanionChange(undefined);
      }
      return;
    }

    if (picked !== this.hoveredIndex) {
      this.hoveredIndex = picked;
      this.lines.rebuild(this.data, this.stars.visuals, this.indexById, this.hoveredIndex);
      this.pushHud(true);
    }
  }

  public pickStarAt(screenX: number, screenY: number): number | undefined {
    const visuals = this.stars.visuals;
    const { width, height, camera } = this.rig;
    if (!visuals.length || !width || !height) return undefined;

    const ndc = new THREE.Vector2((screenX / width) * 2 - 1, -(screenY / height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, camera);

    const selIdx = this.data.selectedId ? this.indexById.get(this.data.selectedId) : undefined;
    const selPoint = selIdx != null ? this.data.points[selIdx] : undefined;
    const activeCluster = selPoint ? this.data.clusters[selPoint.clusterId] : undefined;
    const allowed = activeCluster?.memberIndices;
    let hit: number | undefined;
    let nearest = Infinity;
    let bestIdx: number | undefined;
    let bestDist = 24;
    const tmp = new THREE.Vector3();
    const hits: THREE.Intersection[] = [];

    // 先用包围球排除远处的星，只有指针附近的候选需要精确三角面检测。
    for (const v of visuals) {
      if (!v.body.visible) continue;
      if (allowed) {
        if (v.index === selIdx || !allowed.includes(v.index) ||
            v.repo.decision === "unstarred" || v.repo.decision === "farewell") continue;
      } else if (
        v.repo.decision === "unstarred" ||
        v.repo.decision === "farewell" ||
        !matchesStarFilter(v, this.data.filter)
      ) continue;

      if (this.raycaster.ray.distanceSqToPoint(v.body.position) <= (v.body.scale.x * 1.2) ** 2) {
        this.hitMesh.matrixWorld.copy(v.body.matrix);
        hits.length = 0;
        this.hitMesh.raycast(this.raycaster, hits);
        for (const intersection of hits) {
          if (intersection.distance < nearest) {
            nearest = intersection.distance;
            hit = v.index;
          }
        }
      }
      if (hit != null) continue;
      tmp.copy(v.body.position).project(camera);
      if (tmp.z > 1) continue;
      const sx = (tmp.x * 0.5 + 0.5) * width;
      const sy = (-tmp.y * 0.5 + 0.5) * height;
      const d = Math.hypot(sx - screenX, sy - screenY);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = v.index;
      }
    }
    return hit ?? bestIdx;
  }

  private pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 33) return;
    this.lastHudPush = now;

    const { width, height, camera, panZoom, focusScale, focusOrbitYaw, focusOrbitPitch } = this.rig;
    const visuals = this.stars.visuals;
    const selIdx = this.data.selectedId ? this.indexById.get(this.data.selectedId) : undefined;
    const tmp = new THREE.Vector3();
    const project = (pos: THREE.Vector3) => {
      tmp.copy(pos).project(camera);
      return {
        x: (tmp.x * 0.5 + 0.5) * width,
        y: (-tmp.y * 0.5 + 0.5) * height,
        visible: tmp.z >= -1 && tmp.z <= 1,
      };
    };

    let hoveredStar: HudSnapshot["hoveredStar"] = null;
    if (!this.data.selectedId && this.hoveredIndex != null) {
      const v = visuals[this.hoveredIndex];
      if (v && v.body.visible && v.repo.decision !== "unstarred" && v.repo.decision !== "farewell") {
        const p = project(v.body.position);
        if (p.visible) {
          hoveredStar = {
            id: v.repo.nameWithOwner,
            status: v.status,
            kept: v.repo.decision === "keep",
            x: p.x,
            y: p.y,
          };
        }
      }
    }

    const companions: ProjectedCompanion[] = [];
    let caption: HudSnapshot["caption"] = null;
    if (selIdx != null) {
      const selPoint = this.data.points[selIdx];
      const cluster = selPoint ? this.data.clusters[selPoint.clusterId] : undefined;
      if (cluster) {
        let sumX = 0;
        let maxY = -Infinity;
        let count = 0;
        for (const m of cluster.memberIndices) {
          const mv = visuals[m];
          if (!mv || mv.repo.decision === "unstarred" || mv.repo.decision === "farewell") continue;
          const p = project(mv.body.position);
          if (p.visible) {
            sumX += p.x;
            if (p.y > maxY) maxY = p.y;
            count++;
          }
          if (m !== selIdx) {
            companions.push({
              id: mv.repo.nameWithOwner,
              name: mv.repo.name,
              x: p.x,
              y: p.y,
              visible: p.visible && p.x > -40 && p.x < width + 40 && p.y > -40 && p.y < height + 40,
            });
          }
        }
        if (this.data.constellationMode !== "off" && cluster.label && companions.length > 0 && count > 0) {
          caption = { text: cluster.label, x: sumX / count, y: maxY + 34 };
        }
      }
    }

    const gaze = selIdx != null
      ? (width > 960 ? -0.35 : 0)
      : hoveredStar
        ? (hoveredStar.x * 2) / Math.max(1, width) - 1
        : this.pointerInside
          ? this.pointerNdc.x * 0.6
          : 0;

    const isPanoramaModified = panZoom > 1.01;
    const isDefaultView = this.data.selectedId
      ? Math.abs(focusScale - 1) < 0.01 && Math.abs(focusOrbitYaw) < 0.01 && Math.abs(focusOrbitPitch) < 0.01
      : !isPanoramaModified;
    const sink = this.data.selectedId ? 0 : Math.max(0, Math.min(1, (panZoom - 1.02) / 0.58));

    this.onHudUpdate({
      hoveredStar,
      companions,
      caption,
      gaze,
      isDefaultView,
      zoomPercent: Math.round((this.data.selectedId ? focusScale : panZoom) * 100),
      canZoomIn: this.data.selectedId ? focusScale < FOCUS_MAX_SCALE - 0.01 : panZoom < MAX_ZOOM - 0.01,
      canZoomOut: this.data.selectedId ? focusScale > FOCUS_MIN_SCALE + 0.01 : panZoom > MIN_ZOOM + 0.01,
      isPanoramaModified,
      moonParallax: { x: 0, y: 0, sink },
    });
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    if (document.hidden) return;
    // 镜头、坠落和闪光动画结束后，静置时只需约 30 帧。
    const idle = now - this.lastInteraction > 1200;
    const reducedMotion = this.motion.matches;
    if (idle && (reducedMotion || now - this.lastTime < 27)) return;
    if (this.pendingPointer) {
      this.updateHover(this.pendingPointer.x, this.pendingPointer.y);
      this.pendingPointer = undefined;
    }
    const dt = Math.min(0.05, (now - this.lastTime) * 0.001);
    this.lastTime = now;
    const t = now * 0.001;

    this.dustUniforms.uTime.value = reducedMotion ? 0 : t;

    const selIdx = this.data.selectedId ? this.indexById.get(this.data.selectedId) : undefined;
    this.rig.step({
      dt,
      data: this.data,
      visuals: this.stars.visuals,
      selIdx,
      pointerNdc: this.pointerNdc,
      pointerInside: this.pointerInside,
      reducedMotion,
      focusLight: this.focusLight,
    });

    if (this.burstSprite.visible) {
      this.burstAge += dt;
      if (this.burstAge >= 0.85) {
        this.burstSprite.visible = false;
      } else {
        const p = this.burstAge / 0.85;
        this.burstSprite.scale.setScalar(30 + p * 170);
        (this.burstSprite.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * 0.85;
      }
    }

    const selPoint = selIdx != null ? this.data.points[selIdx] : undefined;
    const activeCluster = selPoint ? this.data.clusters[selPoint.clusterId] : undefined;
    const activeMembers = activeCluster?.memberIndices;

    this.stars.animate({
      dt,
      t,
      height: this.rig.height,
      camera: this.rig.camera,
      selIdx,
      hoveredIndex: this.hoveredIndex,
      hoveredCompanionId: this.data.hoveredCompanionId,
      activeMembers,
      filter: this.data.filter,
      reducedMotion,
    });

    this.renderer.render(this.scene, this.rig.camera);
    if (!idle && (selIdx != null || this.hoveredIndex != null || this.lastHudPush < this.lastInteraction)) {
      this.pushHud(false);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.motion.removeEventListener("change", this.wake);
    document.removeEventListener("visibilitychange", this.wake);
    this.lines.clear();
    this.stars.clear();
    this.starGeometry.dispose();
    this.planeGeometry.dispose();
    this.glowTexture.dispose();
    this.flareTexture.dispose();
    this.saturnRingTexture.dispose();
    this.dashedOrbitTexture.dispose();
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    (this.burstSprite.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
