import * as THREE from "three";
import { NO_CONTACT_SHADOW } from "./effects";

/** Living flames in the grate, and the warm light they throw across the floor. */
const FIRE = {
  width: 0.62,
  height: 0.6,
  layers: 3,
  layerGap: 0.05,
  drawOrder: 5,
  light: { color: 0xff9a3c, intensity: 7, distance: 5.5, decay: 1.6, height: 0.45, forward: 0.55 },
  flicker: { depth: 0.16, fast: 11, slow: 4.3 },
} as const;

const HALF = 0.5;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  float x = vUv.x * 2.0 - 1.0;
  float y = vUv.y;
  float lick = noise(vec2(x * 3.0 + uSeed, y * 2.4 - uTime * 2.2)) * 0.65
             + noise(vec2(x * 7.0 - uSeed, y * 5.0 - uTime * 4.0)) * 0.35;
  float tongue = (1.0 - x * x) * (0.55 + 0.75 * lick) - y;
  float body = smoothstep(0.0, 0.28, tongue);
  vec3 color = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.78, 0.28), smoothstep(0.15, 0.75, tongue));
  gl_FragColor = vec4(color * 1.7, body * smoothstep(0.0, 0.06, y));
  #include <colorspace_fragment>
}
`;

function flame(
  layer: number,
  clock: { value: number },
): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const share = 1 - layer / (FIRE.layers + FIRE.layers);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(FIRE.width * share, FIRE.height * share).translate(
      0,
      FIRE.height * share * HALF,
      0,
    ),
    new THREE.ShaderMaterial({
      uniforms: { uTime: clock, uSeed: { value: layer * Math.PI } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  mesh.position.z = layer * FIRE.layerGap;
  mesh.renderOrder = FIRE.drawOrder + layer;
  mesh.userData[NO_CONTACT_SHADOW] = true;
  return mesh;
}

export class Fire {
  readonly object = new THREE.Group();
  /** Shared by every flame, so one change moves them all. */
  private readonly clock = { value: 0 };
  private readonly flames = Array.from({ length: FIRE.layers }, (_, layer) =>
    flame(layer, this.clock),
  );
  private readonly light = new THREE.PointLight(
    FIRE.light.color,
    FIRE.light.intensity,
    FIRE.light.distance,
    FIRE.light.decay,
  );

  constructor(at: { readonly x: number; readonly y: number; readonly z: number }) {
    this.object.position.set(at.x, at.y, at.z);
    this.light.position.set(0, FIRE.light.height, FIRE.light.forward);
    this.object.add(...this.flames, this.light);
  }

  update(dt: number): void {
    this.clock.value += dt;
    const { depth, fast, slow } = FIRE.flicker;
    const wave = Math.sin(this.clock.value * fast) * Math.sin(this.clock.value * slow);
    this.light.intensity = FIRE.light.intensity * (1 + wave * depth);
  }
}
