import { useEffect, useRef } from "react";
import * as THREE from "three";

// Extend the equator into five rounded tips while keeping both faces convex.
function puffedStar() {
  const geometry = new THREE.SphereGeometry(1, 100, 48);
  geometry.rotateX(Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i);
    const wave = Math.sin(5 * Math.atan2(y, x));
    const radius = .755 + (.213 * wave + .023 * wave ** 2) * (x * x + y * y);
    position.setXYZ(i, x * radius, y * radius, position.getZ(i) * .39);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const vertexShader = `
  varying vec3 n;
  varying vec2 face;
  void main() {
    n = normalMatrix * normal;
    face = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const fragmentShader = `
  varying vec3 n;
  varying vec2 face;
  uniform float blink;

  void main() {
    vec3 normal = normalize(n);
    float light = dot(normal, normalize(vec3(-.45, .8, .65)));
    vec3 gold = mix(vec3(1., .43, .12), vec3(1., .89, .32), smoothstep(-.65, .65, light));
    gold += vec3(0., .08, .29) * smoothstep(.65, 1., light);
    gold += vec3(.1, .21, .45) * pow(1. - max(0., normal.z), 3.);
    gold += vec3(.2, .22, .65) * pow(max(0., dot(normal, normalize(vec3(-.35,.46,1.)))), 55.);

    vec2 p = vec2(abs(face.x), face.y);
    vec2 cheek = (p - vec2(.345, -.113)) / vec2(.154, .1);
    gold = mix(gold, vec3(1., .39, .31), .78 * (1. - smoothstep(.12, 1., length(cheek))));
    vec2 eye = (p - vec2(.226, .036)) / vec2(.071, .113 * blink);
    float smile = length(vec2(max(0., p.x - .086), p.y + .092 - 6. * pow(min(.086, p.x), 2.)));
    float ink = min((length(eye) - 1.) * .071, smile - .024);
    vec3 color = mix(vec3(.28, .13, .12), gold, smoothstep(-.012, .012, ink));
    color += vec3(.95) * (1. - smoothstep(.21, .46, length(eye - vec2(-.18, .38)))) * blink;
    gl_FragColor = vec4(color, 1.);
  }
`;

export function HeroStar({ label, onPick }: { label: string; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setSize(224, 224, false);
    const camera = new THREE.OrthographicCamera(-1.1, 1.1, 1.1, -1.1, .1, 10);
    camera.position.z = 3;
    const scene = new THREE.Scene();
    const blink = { value: 1 };
    const star = new THREE.Mesh(puffedStar(), new THREE.ShaderMaterial({
      uniforms: { blink }, vertexShader, fragmentShader,
    }));
    scene.add(star);

    function render(time: number) {
      const t = time / 1000;
      star.rotation.set(.12 * Math.sin(2 * t), -.16 + .23 * Math.sin(1.6 * t), -.21 + .11 * Math.sin(2.2 * t));
      blink.value = Math.max(.12, Math.min(1, Math.abs(t % 5.7 - 3) * 9));
      renderer.render(scene, camera);
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    function syncMotion() {
      renderer.setAnimationLoop(reduced.matches ? null : render);
      if (reduced.matches) render(0);
    }
    syncMotion();
    reduced.addEventListener("change", syncMotion);
    return () => {
      reduced.removeEventListener("change", syncMotion);
      renderer.setAnimationLoop(null);
      star.geometry.dispose();
      star.material.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <button type="button" className="hero-star" aria-label={label} onClick={onPick}>
      <canvas ref={ref} aria-hidden="true" />
    </button>
  );
}
