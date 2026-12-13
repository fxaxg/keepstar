import * as THREE from "three";
import { starStatus } from "../deck";
import { hashUnit, STATUS_STYLE, type Sky3DSceneData, type StarVisual } from "./types";

export interface StarFieldResources {
  starGeometry: THREE.ExtrudeGeometry;
  glowTexture: THREE.CanvasTexture;
  satGeometry: THREE.SphereGeometry;
  ringGeometry: THREE.TorusGeometry;
  keepRingGeometry: THREE.RingGeometry;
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

      let ringMesh: THREE.Mesh | undefined;
      let satelliteMesh: THREE.Mesh | undefined;

      if (isOwn || hasPr) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: style.color,
          transparent: true,
          opacity: isOwn ? 0.72 : 0.46,
          side: THREE.DoubleSide,
        });
        ringMesh = new THREE.Mesh(this.res.ringGeometry, ringMat);
        ringMesh.scale.setScalar(baseScale * (isOwn ? 1.15 : 0.96));
        ringMesh.rotation.x = isOwn ? 1.18 : 0.95;
        ringMesh.rotation.y = isOwn ? -0.35 : 0.25;
        group.add(ringMesh);

        const satMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
        satelliteMesh = new THREE.Mesh(this.res.satGeometry, satMat);
        satelliteMesh.scale.setScalar(baseScale);
        ringMesh.add(satelliteMesh);
        satelliteMesh.position.set(1.75, 0, 0);
      }

      const keepRingMat = new THREE.MeshBasicMaterial({
        color: 0xffebad,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
      });
      const keepRing = new THREE.Mesh(this.res.keepRingGeometry, keepRingMat);
      keepRing.scale.setScalar(baseScale);
      keepRing.visible = repo.decision === "keep";
      group.add(keepRing);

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
        ringMesh,
        satelliteMesh,
        keepRing,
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
      if (v.keepRing) v.keepRing.visible = repo.decision === "keep";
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
    reducedMotion: boolean;
  }) {
    const { dt, t, height, camera, selIdx, hoveredIndex, hoveredCompanionId, activeMembers, reducedMotion } = params;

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
        const mat = v.starMesh.material as THREE.MeshPhysicalMaterial;
        mat.opacity = Math.max(0, 1 - eased);
        (v.glowSprite.material as THREE.SpriteMaterial).opacity = Math.max(0, (1 - eased) * 0.4);
        continue;
      }

      const targetOpacity =
        selIdx != null ? (isSelected || isCompanion ? 1 : 0.2) : v.repo.decision ? 0.5 : 1;
      v.currentOpacity += (targetOpacity - v.currentOpacity) * Math.min(1, dt * 8);

      const targetScale = v.baseScale * (isSelected ? 1.48 : isHovered ? 1.32 : isCompanion ? 1.12 : 1);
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

      if (v.ringMesh && !reducedMotion) {
        v.ringMesh.rotation.z += dt * (v.isOwn ? 0.25 : 0.45);
        (v.ringMesh.material as THREE.MeshBasicMaterial).opacity =
          (v.isOwn ? 0.72 : 0.46) * v.currentOpacity;
      }

      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.4 + v.phase * 2.2);
      const glowMat = v.glowSprite.material as THREE.SpriteMaterial;
      const baseGlowOpacity = isSelected ? 0.72 : isHovered ? 0.65 : isCompanion ? 0.48 : 0.22 + pulse * 0.2;
      glowMat.opacity = baseGlowOpacity * v.currentOpacity;
      v.glowSprite.scale.setScalar(nextScale * (isSelected ? 6.4 : isHovered ? 5.8 : 4.8 + pulse * 0.6));
      this.camToStar.subVectors(v.group.position, camera.position).normalize();
      v.glowSprite.position.copy(this.camToStar).multiplyScalar(nextScale * 1.45);
    }
  }

  public clear() {
    for (const v of this.visuals) {
      this.root.remove(v.group);
      (v.starMesh.material as THREE.Material).dispose();
      (v.glowSprite.material as THREE.Material).dispose();
      if (v.ringMesh) (v.ringMesh.material as THREE.Material).dispose();
      if (v.satelliteMesh) (v.satelliteMesh.material as THREE.Material).dispose();
      if (v.keepRing) (v.keepRing.material as THREE.Material).dispose();
    }
    this.visuals = [];
  }
}
