import * as THREE from "three";
import { DUST_COUNT, hashUnit } from "./types";

export interface DustUniforms {
  uTime: { value: number };
  uBrightness: { value: number };
  uPixelRatio: { value: number };
}

export function createRoundedStarGeometry(): THREE.ExtrudeGeometry {
  const outer = 1.0;
  const inner = 0.48;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    pts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }

  const shape = new THREE.Shape();
  const roundness = 0.24;
  for (let i = 0; i < 10; i++) {
    const prev = pts[(i + 9) % 10];
    const curr = pts[i];
    const next = pts[(i + 1) % 10];
    const p1x = curr.x + (prev.x - curr.x) * roundness;
    const p1y = curr.y + (prev.y - curr.y) * roundness;
    const p2x = curr.x + (next.x - curr.x) * roundness;
    const p2y = curr.y + (next.y - curr.y) * roundness;
    if (i === 0) shape.moveTo(p1x, p1y);
    else shape.lineTo(p1x, p1y);
    shape.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.11,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

export function createGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.22, "rgba(255,255,255,0.62)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.16)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createDustField(uniforms: DustUniforms): THREE.Points {
  const positions = new Float32Array(DUST_COUNT * 3);
  const colors = new Float32Array(DUST_COUNT * 3);
  const sizes = new Float32Array(DUST_COUNT);
  const phases = new Float32Array(DUST_COUNT);
  const palette = [
    new THREE.Color("#fff1cc"),
    new THREE.Color("#dbeeff"),
    new THREE.Color("#ffdba2"),
    new THREE.Color("#ffffff"),
  ];

  for (let i = 0; i < DUST_COUNT; i++) {
    const rx = hashUnit(i * 13 + 7) - 0.5;
    const ry = hashUnit(i * 29 + 11) - 0.5;
    const rz = hashUnit(i * 47 + 19);
    positions[i * 3] = rx * 2800;
    positions[i * 3 + 1] = ry * 1800;
    positions[i * 3 + 2] = -650 + rz * 820;

    const c = palette[i % palette.length];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    sizes[i] = i % 18 === 0 ? 11 + (i % 7) * 1.4 : 2.6 + (i % 5) * 1.1;
    phases[i] = hashUnit(i * 71 + 3) * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uTime;
      uniform float uPixelRatio;
      void main() {
        vColor = color;
        float twinkle = 0.55 + 0.45 * sin(uTime * (0.9 + fract(aPhase) * 1.2) + aPhase * 6.2831);
        vAlpha = twinkle;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio * (680.0 / max(120.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uBrightness;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.0, d);
        float spark = pow(core, 2.2);
        float alpha = spark * vAlpha * uBrightness * 0.85;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  });

  return new THREE.Points(geo, mat);
}
