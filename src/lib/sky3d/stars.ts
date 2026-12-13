import * as THREE from "three";
import { starStatus } from "../deck";
import { hashUnit, matchesStarFilter, STATUS_STYLE, type Sky3DSceneData, type StarVisual } from "./types";
import type { SkyFilter } from "../../types";

export interface StarFieldResources {
  starGeometry: THREE.ExtrudeGeometry;
  planeGeometry: THREE.PlaneGeometry;
  glowTexture: THREE.CanvasTexture;
  flareTexture: THREE.CanvasTexture;
  saturnRingTexture: THREE.CanvasTexture;
  dashedOrbitTexture: THREE.CanvasTexture;
}

export class StarFieldLayer {
  public readonly root = new THREE.Group();
  public visuals: StarVisual[] = [];
  private camToStar = new THREE.Vector3();

  constructor(private res: StarFieldResources) {}

  public rebuild(data: Sky3DSceneData, width: number, height: number, baseCamZ: number) {
    this.clear();
    const { repos, points, login } = data;
    const loginLower = login?.toLowerCase() ?? "";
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

      const group = new THREE.Group();
      group.position.copy(basePos);

      const mat = new THREE.MeshPhysicalMaterial({
        color: style.color,
        emissive: style.emissive,
        emissiveIntensity: 0.65,
        roughness: 0.24,
        metalness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.18,
        transparent: true,
        opacity: 1,
      });

      const starMesh = new THREE.Mesh(this.res.starGeometry, mat);
      starMesh.scale.setScalar(baseScale);
      const tiltRad = THREE.MathUtils.degToRad(p.tilt);
      starMesh.rotation.z = tiltRad;
      starMesh.userData.starIndex = i;
      group.add(starMesh);

      const glowMat = new THREE.SpriteMaterial({
        map: this.res.glowTexture,
        color: style.color,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.scale.setScalar(baseScale * 5.2);
      group.add(glowSprite);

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
        group.add(ringPlane);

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
        group.add(flareSprite);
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
        group.add(ringPlane);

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

      if (repo.decision === "unstarred") group.visible = false;

      this.root.add(group);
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
        group,
        starMesh,
        glowSprite,
        ringPlane,
        flareSprite,
        fireflySprite,
        fallProgress: repo.decision === "farewell" ? 1 : 0,
        currentOpacity: 1,
      });
    }
  }

  public syncDecisions(repos: Sky3DSceneData["repos"]) {
    for (let i = 0; i < this.visuals.length; i++) {
      const v = this.visuals[i];
      const repo = repos[i];
      if (!repo) continue;
      v.repo = repo;
      if (repo.decision === "unstarred") {
        v.group.visible = false;
      } else {
        v.group.visible = true;
        if (repo.decision !== "farewell") {
          v.fallProgress = 0;
          v.group.position.copy(v.basePos);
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
    activeMembers: Set<number> | null;
    filter?: SkyFilter;
    reducedMotion: boolean;
  }) {
    const { dt, t, height, camera, selIdx, hoveredIndex, hoveredCompanionId, activeMembers, filter, reducedMotion } = params;

    for (const v of this.visuals) {
      if (!v.group.visible) continue;
      const isSelected = selIdx === v.index;
      const isCompanion = Boolean(selIdx != null && !isSelected && activeMembers?.has(v.index));
      const isHovered =
        (selIdx == null && hoveredIndex === v.index) ||
        (isCompanion && hoveredCompanionId === v.repo.nameWithOwner);

      if (v.repo.decision === "farewell" && !isSelected) {
        v.fallProgress = Math.min(1, v.fallProgress + dt * 1.15);
        const eased = v.fallProgress * v.fallProgress;
        v.group.position.set(
          v.basePos.x * (1 - eased * 0.45),
          v.basePos.y - eased * height * 0.65,
          v.basePos.z - eased * 180
        );
        const s = v.baseScale * (1 - eased * 0.82);
        v.starMesh.scale.setScalar(Math.max(0.2, s));
        const fade = Math.max(0, 1 - eased);
        const mat = v.starMesh.material as THREE.MeshPhysicalMaterial;
        mat.opacity = fade;
        (v.glowSprite.material as THREE.SpriteMaterial).opacity = fade * 0.4;
        if (v.ringPlane) (v.ringPlane.material as THREE.MeshBasicMaterial).opacity = fade * 0.6;
        if (v.flareSprite) (v.flareSprite.material as THREE.SpriteMaterial).opacity = fade * 0.4;
        if (v.fireflySprite) (v.fireflySprite.material as THREE.SpriteMaterial).opacity = fade * 0.6;
        continue;
      }

      const matched = matchesStarFilter(v, filter);
      const targetOpacity =
        selIdx != null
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
              : 1;
      v.currentOpacity += (targetOpacity - v.currentOpacity) * Math.min(1, dt * 8);

      const targetScale =
        v.baseScale *
        (isSelected ? 1.48 : isHovered ? 1.32 : isCompanion ? 1.12 : filter && matched ? 1.14 : 1);
      const nextScale = THREE.MathUtils.lerp(v.starMesh.scale.x, targetScale, Math.min(1, dt * 10));
      v.starMesh.scale.setScalar(nextScale);

      const mat = v.starMesh.material as THREE.MeshPhysicalMaterial;
      mat.opacity = v.currentOpacity;
      mat.emissiveIntensity = isSelected ? 1.15 : isHovered ? 0.95 : isCompanion ? 0.78 : 0.58;

      if (isSelected && !reducedMotion) {
        v.starMesh.rotation.y += dt * 0.68;
        v.starMesh.rotation.x = Math.sin(t * 0.85) * 0.26;
        v.starMesh.rotation.z = v.tilt + Math.sin(t * 0.48) * 0.08;
      } else if (isHovered && !reducedMotion) {
        v.starMesh.rotation.y += dt * 0.9;
        v.starMesh.rotation.x = THREE.MathUtils.lerp(v.starMesh.rotation.x, 0.14, Math.min(1, dt * 6));
      } else {
        v.starMesh.rotation.y = Math.sin(t * 0.45 + v.phase) * 0.16;
        v.starMesh.rotation.x = Math.cos(t * 0.38 + v.phase) * 0.1;
        v.starMesh.rotation.z = v.tilt;
      }

      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.4 + v.phase * 2.2);
      const glowMat = v.glowSprite.material as THREE.SpriteMaterial;
      const baseGlowOpacity = isSelected ? 0.72 : isHovered ? 0.65 : isCompanion ? 0.48 : 0.22 + pulse * 0.2;
      glowMat.opacity = baseGlowOpacity * v.currentOpacity;
      v.glowSprite.scale.setScalar(nextScale * (isSelected ? 6.4 : isHovered ? 5.8 : 4.8 + pulse * 0.6));
      this.camToStar.subVectors(v.group.position, camera.position).normalize();
      v.glowSprite.position.copy(this.camToStar).multiplyScalar(nextScale * 1.45);

      // Soft glowing Saturn ring (own) / dashed stardust orbit ring (PR contributor)
      // Gently fade out the ring on the actively focused star so its 3D spin stays clean and unobstructed
      const ringFocusFade = isSelected ? 0 : 1;
      if (v.ringPlane) {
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
        v.flareSprite.position.copy(this.camToStar).multiplyScalar(nextScale * 1.35);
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
  }

  public clear() {
    for (const v of this.visuals) {
      this.root.remove(v.group);
      (v.starMesh.material as THREE.Material).dispose();
      (v.glowSprite.material as THREE.Material).dispose();
      if (v.ringPlane) (v.ringPlane.material as THREE.Material).dispose();
      if (v.flareSprite) (v.flareSprite.material as THREE.Material).dispose();
      if (v.fireflySprite) (v.fireflySprite.material as THREE.Material).dispose();
    }
    this.visuals = [];
  }
}
