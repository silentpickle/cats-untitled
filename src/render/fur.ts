import * as THREE from "three";
import { NO_CONTACT_SHADOW } from "./effects";

/**
 * Fur as a stack of thin shells: the same body drawn again and again, each copy pushed a little further out
 * and cut into tapering tufts, so the outline goes soft. How long it grows at each spot comes from the
 * model's own `COLOR_0` (0 on the nose, 1 on the ruff and tail). See docs/DESIGN.md#cats-and-fur.
 */
export interface FurLook {
  /** Longest hair, in the model's own metres. */
  readonly length: number;
  /** Tufts per metre: lower is chunkier, and easier to see from the high camera. */
  readonly density: number;
  readonly root: number;
  readonly tip: number;
}

const FUR = {
  roughness: 0.72,
  /** Share of a hair's length it is swept back along the body and pulled down by its own weight. */
  sweep: 0.8,
  droop: 0.35,
  /** Light catching the ends of the hair where the body curves away: what lifts black fur off a dark floor. */
  rim: 0.32,
  rimPower: 2.6,
  rimColor: 0xa9adc0,
} as const;

/** The mesh attribute the shader reads, renamed so Three.js does not tint the body with it. */
const LENGTH_ATTRIBUTE = "furLength";

const VERTEX_HEAD = /* glsl */ `
attribute vec4 ${LENGTH_ATTRIBUTE};
uniform float uShell;
uniform float uLength;
uniform float uSweep;
uniform float uDroop;
varying vec3 vRest;
varying float vFur;
`;

/** Runs before skinning, so the hair bends with the bones. +z is the nose, so sweeping back is -z. */
const VERTEX_GROW = /* glsl */ `
#include <begin_vertex>
vRest = position;
vFur = ${LENGTH_ATTRIBUTE}.r;
{
  float reach = uLength * vFur * uShell;
  vec3 lean = vec3(0.0, -uDroop, -uSweep) * uShell;
  transformed += normalize(normalize(objectNormal) + lean) * reach;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uShell;
uniform float uDensity;
uniform vec3 uTip;
uniform vec3 uRim;
uniform float uRimPower;
varying vec3 vRest;
varying float vFur;

vec3 furHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

/** Distance to the nearest tuft's middle (x) and that tuft's own random height (y). */
vec2 nearestTuft(vec3 p) {
  vec3 cell = floor(p);
  vec3 at = fract(p);
  vec2 best = vec2(8.0, 0.0);
  for (int x = -1; x <= 1; x++)
  for (int y = -1; y <= 1; y++)
  for (int z = -1; z <= 1; z++) {
    vec3 offset = vec3(float(x), float(y), float(z));
    vec3 random = furHash(cell + offset);
    float gap = length(offset + random - at);
    if (gap < best.x) best = vec2(gap, random.z);
  }
  return best;
}
`;

const FRAGMENT_CUT = /* glsl */ `
#include <color_fragment>
{
  // Bare skin: the nose, the lips, the lids and the insides of the ears.
  if (vFur < 0.14) discard;
  // Cells stretched nose to tail, and slid back with height, so the tufts lie along him like hair.
  vec3 lie = vRest * vec3(1.0, 1.0, 0.36);
  vec2 tuft = nearestTuft(lie * uDensity);
  float tall = mix(0.55, 1.0, tuft.y);
  float taper = 0.8 * sqrt(max(0.0, 1.0 - uShell / tall));
  if (tuft.x > taper) discard;
  diffuseColor.rgb = mix(diffuseColor.rgb, uTip, uShell * uShell);
}
`;

const FRAGMENT_RIM = /* glsl */ `
{
  float edge = 1.0 - saturate(dot(normalize(vViewPosition), normal));
  outgoingLight += uRim * pow(edge, uRimPower) * uShell;
}
#include <opaque_fragment>
`;

function shellMaterial(look: FurLook, shell: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: look.root, roughness: FUR.roughness });
  const uniforms = {
    uShell: { value: shell },
    uLength: { value: look.length },
    uSweep: { value: FUR.sweep },
    uDroop: { value: FUR.droop },
    uDensity: { value: look.density },
    uTip: { value: new THREE.Color(look.tip) },
    uRim: { value: new THREE.Color(FUR.rimColor).multiplyScalar(FUR.rim) },
    uRimPower: { value: FUR.rimPower },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      VERTEX_HEAD + shader.vertexShader.replace("#include <begin_vertex>", VERTEX_GROW);
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace("#include <color_fragment>", FRAGMENT_CUT)
        .replace("#include <opaque_fragment>", FRAGMENT_RIM);
  };
  // Every shell runs the same program; only its uniforms differ.
  material.customProgramCacheKey = () => "cat-fur";
  return material;
}

/** Moves the painted fur lengths out of the colour slot, where Three.js would multiply them into the fur. */
function takeFurLengths(mesh: THREE.Mesh): void {
  if (!mesh.geometry.hasAttribute("color")) {
    throw new Error(`cat model: ${mesh.name} has no fur lengths painted on it`);
  }
  mesh.geometry.setAttribute(LENGTH_ATTRIBUTE, mesh.geometry.getAttribute("color"));
  mesh.geometry.deleteAttribute("color");
}

/** The coat on one body mesh, sharing its shape and skeleton. */
export class Fur {
  private shells: THREE.SkinnedMesh[] = [];

  constructor(
    private readonly body: THREE.SkinnedMesh,
    private readonly look: FurLook,
  ) {
    takeFurLengths(body);
    // The skin shows between the hairs and on the eyelids, so it is the colour of the hair's roots.
    const skin = body.material as THREE.MeshStandardMaterial;
    skin.color.setHex(look.root);
    skin.roughness = FUR.roughness;
  }

  /** Regrows the coat with this many shells. */
  grow(count: number): void {
    this.shave();
    this.shells = Array.from({ length: count }, (_, i) => this.shell((i + 1) / count));
  }

  private shave(): void {
    for (const shell of this.shells) {
      shell.removeFromParent();
      (shell.material as THREE.Material).dispose();
    }
  }

  private shell(height: number): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(this.body.geometry, shellMaterial(this.look, height));
    mesh.bind(this.body.skeleton, this.body.bindMatrix);
    mesh.position.copy(this.body.position);
    mesh.quaternion.copy(this.body.quaternion);
    mesh.scale.copy(this.body.scale);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.userData[NO_CONTACT_SHADOW] = true;
    this.body.parent?.add(mesh);
    return mesh;
  }

  set visible(shown: boolean) {
    for (const shell of this.shells) {
      shell.visible = shown;
    }
  }
}
