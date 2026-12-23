import * as THREE from "three";
import { NO_CONTACT_SHADOW } from "./effects";

/**
 * Fur as a stack of thin shells: the same body drawn again and again, each copy pushed a little further out
 * and cut into tapering hairs, so the outline goes soft. How long it grows at each spot comes from the
 * model's `COLOR_0` (0 on the nose, 1 at its longest), and which way it lies from `_FLOW`. See
 * docs/DESIGN.md#cats-and-fur.
 */
export interface FurLook {
  /** Longest hair, in the model's own metres. */
  readonly length: number;
  /** Hairs per metre, up close. */
  readonly density: number;
  readonly root: number;
  readonly tip: number;
}

const FUR = {
  /** The hairs' own gloss is added as `sheen`. */
  roughness: 0.95,
  /** Share of a hair's length it stands off the skin, and lies back along it. Short coats lie nearly flat. */
  rise: 0.34,
  lay: 0.9,
  droop: 0.12,
  /** The band of light across combed hair: strength, and how tight the sharp and the soft band are. */
  sheen: 0.2,
  sheenTight: 60,
  sheenSoft: 10,
  /** Light catching the ends of the hair where the body curves away: what lifts black fur off a dark floor. */
  rim: 0.24,
  rimPower: 3,
  rimColor: 0xb2b0ba,
} as const;

/** The mesh attributes the shader reads. The length is renamed so Three.js does not tint the body with it. */
const LENGTH_ATTRIBUTE = "furLength";
/** `_FLOW` in the model file; the loader lowers its case. */
const FLOW_ATTRIBUTE = "_flow";

const VERTEX_HEAD = /* glsl */ `
attribute vec4 ${LENGTH_ATTRIBUTE};
attribute vec3 ${FLOW_ATTRIBUTE};
uniform float uShell;
uniform float uLength;
uniform vec3 uGrow;
varying vec3 vRest;
varying vec3 vAlong;
varying float vFur;
`;

const VERTEX_COMB = /* glsl */ `
#include <skinnormal_vertex>
vAlong = normalMatrix * (skinMatrix * vec4(${FLOW_ATTRIBUTE}, 0.0)).xyz;
`;

/** Runs before skinning, so the hair bends with the bones. Hairs leave the skin upright and curve over. */
const VERTEX_GROW = /* glsl */ `
#include <begin_vertex>
vRest = position;
vFur = ${LENGTH_ATTRIBUTE}.r;
{
  float reach = uLength * vFur * uShell;
  vec3 stand = normalize(normal) * uGrow.x;
  vec3 lie = ${FLOW_ATTRIBUTE} * uGrow.y * uShell;
  transformed += (stand + lie - vec3(0.0, uGrow.z * uShell, 0.0)) * reach;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uShell;
uniform float uDensity;
uniform vec3 uTip;
uniform vec3 uRim;
uniform float uRimPower;
uniform vec3 uSheen;
varying vec3 vRest;
varying vec3 vAlong;
varying float vFur;
float furShade = 1.0;

vec3 furHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

/** Distance to the nearest hair's middle (x) and that hair's own random number (y). */
vec2 nearestHair(vec3 p) {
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

/**
 * Hairs thinner than a pixel only shimmer, so far away they are gathered into locks. How many doublings that
 * takes; the locks also lose their contrast with it, so a distant cat is smooth and not speckled.
 */
float crowding(float pixel) {
  return log2(max(1.0, uDensity * pixel * 1.1));
}

float strand(vec3 along, vec3 halfway, float tight) {
  float lean = dot(along, halfway);
  return pow(max(0.0, 1.0 - lean * lean), tight);
}
`;

const FRAGMENT_CUT = /* glsl */ `
#include <color_fragment>
{
  // Bare skin: the nose, the lips, the lids and the insides of the ears.
  if (vFur < 0.03) discard;
  // The mean of the two directions: a flank seen edge-on is stretched one way only, and is still close by.
  float pixel = sqrt(length(dFdx(vRest)) * length(dFdy(vRest))) * 1.4;
  float crowd = crowding(pixel);
  float density = uDensity * exp2(-ceil(crowd));
  vec2 hair = nearestHair(vRest * density);
  float tall = mix(0.6, 1.0, hair.y);
  // From afar the gaps close: a sleek coat, and no dark skin flickering through between the locks.
  float closed = smoothstep(0.3, 3.0, crowd);
  float taper = mix(0.8 * sqrt(max(0.0, 1.0 - uShell / tall)), 1.3, closed);
  float soft = min(0.4, pixel * density * 0.5);
  diffuseColor.a = 1.0 - smoothstep(taper - soft, taper + soft * 0.5, hair.x);
  if (diffuseColor.a < 0.05) discard;
  furShade = 1.0 + (hair.y - 0.5) * 0.7 / (1.0 + crowd * crowd);
  diffuseColor.rgb = mix(diffuseColor.rgb, uTip, uShell * uShell * (1.0 - closed * 0.4)) * furShade;
}
`;

/** The gloss runs across the hair, not around the body, and only where light really lands (`lit`). */
const FRAGMENT_SHINE = /* glsl */ `
{
  vec3 eye = normalize(vViewPosition);
  float edge = 1.0 - saturate(dot(eye, normal));
  // Without the plain surface reflection, which greys black fur all over.
  outgoingLight = totalDiffuse + uRim * pow(edge, uRimPower) * uShell;
  #if NUM_DIR_LIGHTS > 0
  vec3 lit = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.001));
  vec3 along = normalize(normalize(vAlong) + normal * (furShade - 1.0) * 0.5);
  vec3 halfway = normalize(directionalLights[0].direction + eye);
  float band = strand(along, halfway, uSheen.y) + 0.35 * strand(along, halfway, uSheen.z);
  outgoingLight += lit * band * uSheen.x * uShell * furShade;
  #endif
}
#include <opaque_fragment>
`;

function shellMaterial(look: FurLook, shell: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: look.root, roughness: FUR.roughness });
  material.alphaToCoverage = true;
  // The hairs' alpha only thins them. Written to the picture, it would let the web page show through the cat.
  material.blending = THREE.CustomBlending;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.ZeroFactor;
  material.blendSrcAlpha = THREE.ZeroFactor;
  material.blendDstAlpha = THREE.OneFactor;
  const uniforms = {
    uShell: { value: shell },
    uLength: { value: look.length },
    uGrow: { value: new THREE.Vector3(FUR.rise, FUR.lay, FUR.droop) },
    uDensity: { value: look.density },
    uTip: { value: new THREE.Color(look.tip) },
    uRim: { value: new THREE.Color(FUR.rimColor).multiplyScalar(FUR.rim) },
    uRimPower: { value: FUR.rimPower },
    uSheen: { value: new THREE.Vector3(FUR.sheen, FUR.sheenTight, FUR.sheenSoft) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      VERTEX_HEAD +
      shader.vertexShader
        .replace("#include <skinnormal_vertex>", VERTEX_COMB)
        .replace("#include <begin_vertex>", VERTEX_GROW);
    shader.fragmentShader =
      FRAGMENT_HEAD +
      shader.fragmentShader
        .replace("#include <color_fragment>", FRAGMENT_CUT)
        .replace("#include <opaque_fragment>", FRAGMENT_SHINE);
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
  if (!mesh.geometry.hasAttribute(FLOW_ATTRIBUTE)) {
    throw new Error(`cat model: ${mesh.name} does not say which way its fur lies`);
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
    // The same list, not a copy: where a clip bulges the skin at a folded joint, the hair bulges with it.
    mesh.morphTargetInfluences = this.body.morphTargetInfluences;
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
