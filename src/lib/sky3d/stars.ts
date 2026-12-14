import * as THREE from "three";
import { starStatus } from "../deck";
import {
  COMPANION_SCALE, hashUnit, matchesStarFilter, SELECTED_STAR_SCALE, STATUS_STYLE,
  type Sky3DSceneData, type StarVisual,
} from "./types";
import type { SkyFilter } from "../../types";

export interface StarFieldResources {
  starGeometry: THREE.ExtrudeGeometry;
  planeGeometry: THREE.PlaneGeometry;
  glowTexture: THREE.CanvasTexture;
  flareTexture: THREE.CanvasTexture;
  saturnRingTexture: THREE.CanvasTexture;
  dashedOrbitTexture: THREE.CanvasTexture;
}

// 实例属性保留每颗星的颜色、亮度、透明度和呼吸节奏。
class StarBatch {
  readonly stars: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  readonly halos: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private colors: THREE.InstancedBufferAttribute;
  private emission: THREE.InstancedBufferAttribute;
  private haloColors: THREE.InstancedBufferAttribute;
  private halo = new THREE.Object3D();

  constructor(res: StarFieldResources, size: number) {
    const attribute = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(n * size), n)
      .setUsage(THREE.DynamicDrawUsage);
    this.colors = attribute(4);
    this.haloColors = attribute(4);
    this.emission = attribute(3);

    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: .24, metalness: .14,
      clearcoat: .85, clearcoatRoughness: .18, transparent: true,
    });
    // Three 的物理材质默认共用一个自发光颜色，改由顶点着色器逐实例传入。
    material.onBeforeCompile = shader => {
      shader.vertexShader = "attribute vec3 starEmission; varying vec3 vEmission;\n" +
        shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvEmission = starEmission;");
      shader.fragmentShader = "varying vec3 vEmission;\n" +
        shader.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = vEmission;");
    };
    const shape = res.starGeometry.clone();
    shape.setAttribute("color", this.colors);
    shape.setAttribute("starEmission", this.emission);
    this.stars = new THREE.InstancedMesh(shape, material, size);
    const plane = res.planeGeometry.clone();
    plane.setAttribute("color", this.haloColors);
    this.halos = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({
      map: res.glowTexture, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }), size);
    for (const mesh of [this.stars, this.halos]) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
    }
    this.halos.renderOrder = 1;
  }

  begin(camera: THREE.Camera) {
    this.stars.count = this.halos.count = 0;
    this.halo.quaternion.copy(camera.quaternion);
  }

  append(v: StarVisual, alpha: number, intensity: number, glow: number, size: number, camera: THREE.Camera) {
    const { body, color, emissive } = v;
    const i = this.stars.count++;
    body.updateMatrix();
    this.stars.setMatrixAt(i, body.matrix);
    this.colors.setXYZW(i, color.r, color.g, color.b, alpha);
    this.emission.setXYZ(i, emissive.r * intensity, emissive.g * intensity, emissive.b * intensity);

    this.halo.position.subVectors(body.position, camera.position).setLength(body.scale.x * 1.45).add(body.position);
    this.halo.scale.setScalar(size);
    this.halo.updateMatrix();
    this.halos.setMatrixAt(this.halos.count++, this.halo.matrix);
    this.haloColors.setXYZW(i, color.r, color.g, color.b, glow);
  }

  upload() {
    this.stars.instanceMatrix.needsUpdate = this.halos.instanceMatrix.needsUpdate = true;
    this.colors.needsUpdate = this.emission.needsUpdate = this.haloColors.needsUpdate = true;
  }

  dispose() {
    for (const mesh of [this.stars, this.halos]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

export class StarFieldLayer {
  public readonly root = new THREE.Group();
  public visuals: StarVisual[] = [];
  private batch?: StarBatch;
  private seenIds = new Set<string>();

  constructor(private res: StarFieldResources) {}

  public rebuild(data: Sky3DSceneData, width: number, height: number, baseCamZ: number) {
    this.clear();
    const { repos, points, login } = data;
    const loginLower = login?.toLowerCase() ?? "";
    if (!points.length) {
      this.seenIds.clear();
      return;
    }
    const nextSeen = new Set<string>();
    this.batch = new StarBatch(this.res, points.length);
    this.root.add(this.batch.stars, this.batch.halos);
    const now = new Date();

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const repo = repos[i];
      if (!p || !repo) continue;

      const status = starStatus(repo, now);
      const style = STATUS_STYLE[status] ?? STATUS_STYLE.unknown;
      const isOwn = Boolean(loginLower) && repo.owner.toLowerCase() === loginLower;
      const hasPr = !isOwn && repo.prs.length > 0;

      const clusterDepth = (hashUnit(p.clusterId * 97 + 13) - 0.55) * 165;
      const localDepth = (hashUnit(i * 53 + 7) - 0.5) * 44;
      const z = clusterDepth + localDepth;
      const persp = (baseCamZ - z) / baseCamZ;
      const x = (p.x - width * 0.5) * persp;
      const y = -(p.y - height * 0.5) * persp;
      const basePos = new THREE.Vector3(x, y, z);
      const baseScale = Math.max(4.5, p.size * 0.58 * persp);

      const alreadySeen = this.seenIds.has(repo.nameWithOwner);
      nextSeen.add(repo.nameWithOwner);
      const spawnDelay = alreadySeen ? 0 : hashUnit(i * 71 + 19) * 0.55;
      const spawnProgress = alreadySeen ? 1 : 0;

      const body = new THREE.Object3D();
      body.position.copy(basePos);
      body.scale.setScalar(alreadySeen ? baseScale : baseScale * 0.25);
      const tiltRad = THREE.MathUtils.degToRad(p.tilt);
      body.rotation.z = tiltRad;

      let ringPlane: THREE.Mesh | undefined;
      let flareSprite: THREE.Sprite | undefined;
      let fireflySprite: THREE.Sprite | undefined;

      if (isOwn) {
        const ringMat = new THREE.MeshBasicMaterial({
          map: this.res.saturnRingTexture,
          color: 0xffe9b5,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        ringPlane = new THREE.Mesh(this.res.planeGeometry, ringMat);
        ringPlane.scale.setScalar(baseScale * 5.1);
        ringPlane.rotation.set(1.16, -0.32, 0);
        this.root.add(ringPlane);

        const flareMat = new THREE.SpriteMaterial({
          map: this.res.flareTexture,
          color: 0xfff3d4,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        flareSprite = new THREE.Sprite(flareMat);
        flareSprite.scale.setScalar(baseScale * 6.0);
        this.root.add(flareSprite);
      } else if (hasPr) {
        const orbitMat = new THREE.MeshBasicMaterial({
          map: this.res.dashedOrbitTexture,
          color: style.color,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        ringPlane = new THREE.Mesh(this.res.planeGeometry, orbitMat);
        ringPlane.scale.setScalar(baseScale * 4.7);
        ringPlane.rotation.set(1.06, 0.28, 0);
        this.root.add(ringPlane);

        const fireflyMat = new THREE.SpriteMaterial({
          map: this.res.glowTexture,
          color: 0xfff8de,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        fireflySprite = new THREE.Sprite(fireflyMat);
        fireflySprite.scale.setScalar(0.28);
        fireflySprite.position.set(0.37, 0, 0);
        ringPlane.add(fireflySprite);
      }

      body.visible = repo.decision !== "unstarred";
      this.visuals.push({
        index: i,
        repo,
        status,
        basePos,
        baseScale,
        tilt: tiltRad,
        phase: (i % 19) * 0.41,
        isOwn,
        hasPr,
        body,
        color: new THREE.Color(style.color),
        emissive: new THREE.Color(style.emissive),
        ringPlane,
        flareSprite,
        fireflySprite,
        fallProgress: repo.decision === "farewell" ? 1 : 0,
        currentOpacity: alreadySeen ? 1 : 0,
        spawnDelay,
        spawnProgress,
      });
    }
    this.seenIds = nextSeen;
  }

  public syncDecisions(repos: Sky3DSceneData["repos"]) {
    for (let i = 0; i < this.visuals.length; i++) {
      const v = this.visuals[i];
      const repo = repos[i];
      if (!repo) continue;
      v.repo = repo;
      if (repo.decision === "unstarred") {
        v.body.visible = false;
      } else {
        v.body.visible = true;
        if (repo.decision !== "farewell") {
          v.fallProgress = 0;
          v.body.position.copy(v.basePos);
        }
      }
    }
  }

  public animate(params: {
    dt: number;
    t: number;
    height: number;
    camera: THREE.Camera;
    selIdx?: number;
    hoveredIndex?: number;
    hoveredCompanionId?: string;
    activeMembers?: number[];
    filter?: SkyFilter;
    reducedMotion: boolean;
  }) {
    const { dt, t, height, camera, selIdx, hoveredIndex, hoveredCompanionId, activeMembers, filter, reducedMotion } = params;

    const batch = this.batch;
    if (!batch) return;
    batch.begin(camera);
    for (const v of this.visuals) {
      const visible = v.body.visible && v.fallProgress < 1;
      if (v.ringPlane) v.ringPlane.visible = visible;
      if (v.flareSprite) v.flareSprite.visible = visible;
      if (!visible) continue;
      const isSelected = selIdx === v.index;
      const isCompanion = Boolean(selIdx != null && !isSelected && activeMembers?.includes(v.index));
      const isHovered =
        (selIdx == null && hoveredIndex === v.index) ||
        (isCompanion && hoveredCompanionId === v.repo.nameWithOwner);

      if (v.repo.decision === "farewell" && !isSelected) {
        v.fallProgress = Math.min(1, v.fallProgress + dt * 1.15);
        const eased = v.fallProgress * v.fallProgress;
        v.body.position.set(
          v.basePos.x * (1 - eased * 0.45),
          v.basePos.y - eased * height * 0.65,
          v.basePos.z - eased * 180
        );
        const s = v.baseScale * (1 - eased * 0.82);
        v.body.scale.setScalar(Math.max(0.2, s));
        const fade = Math.max(0, 1 - eased);
        batch.append(v, fade, .58, fade * .4, s * 5.2, camera);
        v.ringPlane?.position.copy(v.body.position);
        v.flareSprite?.position.copy(v.body.position);
        if (v.ringPlane) (v.ringPlane.material as THREE.MeshBasicMaterial).opacity = fade * 0.6;
        if (v.flareSprite) (v.flareSprite.material as THREE.SpriteMaterial).opacity = fade * 0.4;
        if (v.fireflySprite) (v.fireflySprite.material as THREE.SpriteMaterial).opacity = fade * 0.6;
        continue;
      }

      if (v.spawnProgress < 1) {
        if (reducedMotion) {
          v.spawnProgress = 1;
        } else if (v.spawnDelay > 0) {
          v.spawnDelay = Math.max(0, v.spawnDelay - dt);
        } else {
          v.spawnProgress = Math.min(1, v.spawnProgress + dt * 1.9);
        }
      }
      const spawnEase = 1 - Math.pow(1 - v.spawnProgress, 3);

      const matched = matchesStarFilter(v, filter);
      const targetOpacity =
        (selIdx != null
          ? isSelected || isCompanion
            ? 1
            : 0.18
          : filter
            ? matched
              ? v.repo.decision
                ? 0.55
                : 1
              : 0.08
            : v.repo.decision
              ? 0.5
              : 1) * spawnEase;
      v.currentOpacity += (targetOpacity - v.currentOpacity) * Math.min(1, dt * 8);

      const targetScale =
        v.baseScale *
        (0.25 + 0.75 * spawnEase) *
        (isSelected ? SELECTED_STAR_SCALE : isHovered ? 1.32 : isCompanion ? COMPANION_SCALE : filter && matched ? 1.14 : 1);
      const nextScale = THREE.MathUtils.lerp(v.body.scale.x, targetScale, Math.min(1, dt * 10));
      v.body.scale.setScalar(nextScale);

      const intensity = isSelected ? 1.15 : isHovered ? 0.95 : isCompanion ? 0.78 : 0.58;

      if (isSelected && !reducedMotion) {
        v.body.rotation.y += dt * 0.68;
        v.body.rotation.x = Math.sin(t * 0.85) * 0.26;
        v.body.rotation.z = v.tilt + Math.sin(t * 0.48) * 0.08;
      } else if (isHovered && !reducedMotion) {
        v.body.rotation.y += dt * 0.9;
        v.body.rotation.x = THREE.MathUtils.lerp(v.body.rotation.x, 0.14, Math.min(1, dt * 6));
      } else {
        v.body.rotation.y = Math.sin((reducedMotion ? 0 : t * 0.45) + v.phase) * 0.16;
        v.body.rotation.x = Math.cos((reducedMotion ? 0 : t * 0.38) + v.phase) * 0.1;
        v.body.rotation.z = v.tilt;
      }

      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.4 + v.phase * 2.2);
      const baseGlowOpacity = isSelected ? 0.72 : isHovered ? 0.65 : isCompanion ? 0.48 : 0.22 + pulse * 0.2;
      const glowSize = nextScale * (isSelected ? 6.4 : isHovered ? 5.8 : 4.8 + pulse * .6);
      batch.append(v, v.currentOpacity, intensity, baseGlowOpacity * v.currentOpacity, glowSize, camera);

      // Soft glowing Saturn ring (own) / dashed stardust orbit ring (PR contributor)
      // Gently fade out the ring on the actively focused star so its 3D spin stays clean and unobstructed
      const ringFocusFade = isSelected ? 0 : 1;
      if (v.ringPlane) {
        v.ringPlane.position.copy(v.body.position);
        const ringScale = nextScale * (v.isOwn ? 5.15 : 4.75);
        v.ringPlane.scale.setScalar(ringScale);
        if (!reducedMotion) {
          v.ringPlane.rotation.z += dt * (v.isOwn ? 0.16 : 0.36);
        }
        const ringMat = v.ringPlane.material as THREE.MeshBasicMaterial;
        const targetRingOpacity = (v.isOwn ? 0.88 : 0.82) * v.currentOpacity * ringFocusFade;
        ringMat.opacity = THREE.MathUtils.lerp(ringMat.opacity, targetRingOpacity, Math.min(1, dt * 8));
      }

      // Own repository: subtle 4-point cross flare behind the 3D star
      if (v.flareSprite) {
        const flarePulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.1 + v.phase);
        const flareMat = v.flareSprite.material as THREE.SpriteMaterial;
        flareMat.opacity = (isSelected ? 0.72 : 0.36 + flarePulse * 0.2) * v.currentOpacity;
        v.flareSprite.scale.setScalar(nextScale * (isSelected ? 7.0 : 5.4 + flarePulse * 0.7));
        v.flareSprite.position.subVectors(v.body.position, camera.position).setLength(nextScale * 1.35).add(v.body.position);
      }

      // PR contributor: glowing firefly riding along the dashed orbit ring
      if (v.fireflySprite) {
        const fireflyPulse = reducedMotion ? 0.8 : 0.72 + 0.28 * Math.sin(t * 2.6 + v.phase);
        const fireflyMat = v.fireflySprite.material as THREE.SpriteMaterial;
        const targetFireflyOpacity = fireflyPulse * v.currentOpacity * ringFocusFade;
        fireflyMat.opacity = THREE.MathUtils.lerp(fireflyMat.opacity, targetFireflyOpacity, Math.min(1, dt * 8));
        v.fireflySprite.scale.setScalar(0.24 + fireflyPulse * 0.08);
      }
    }
    batch.upload();
  }

  public clear() {
    this.root.clear();
    this.batch?.dispose();
    this.batch = undefined;
    for (const v of this.visuals) {
      if (v.ringPlane) (v.ringPlane.material as THREE.Material).dispose();
      if (v.flareSprite) (v.flareSprite.material as THREE.Material).dispose();
      if (v.fireflySprite) (v.fireflySprite.material as THREE.Material).dispose();
    }
    this.visuals = [];
  }
}
