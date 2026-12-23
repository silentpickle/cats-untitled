import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { SurfaceName } from "../house/types";
import { loadGltf } from "./models";
import { SURFACES, surfaceTexture } from "./surfaces";

/**
 * The house's furniture models, joined into a handful of meshes. Sixty pieces of up to six materials each
 * would be hundreds of draws a frame, three times over with shadows; none of them ever move, so parts that
 * share a finish become one mesh that carries its colours on its corners. See docs/DESIGN.md#house-props.
 */
export interface Placement {
  readonly prop: string;
  readonly at: THREE.Matrix4;
}

/** Parts the game paints with its own pattern, by the material name in the model. */
const PATTERNED: Readonly<Partial<Record<string, SurfaceName>>> = { granite: "granite" };

/** Finishes closer than this look the same, so they share a mesh. */
const ROUGHNESS_STEP = 0.1;
const METAL_CUTOFF = 0.5;
const POSITION_SIZE = 3;
const UV_SIZE = 2;
const WHITE = new THREE.Color(1, 1, 1);

interface Bucket {
  readonly material: THREE.MeshStandardMaterial;
  readonly parts: THREE.BufferGeometry[];
}

function snap(roughness: number): number {
  return Math.round(roughness / ROUGHNESS_STEP) * ROUGHNESS_STEP;
}

function glows(material: THREE.MeshStandardMaterial): boolean {
  return material.emissiveIntensity > 0 && material.emissive.getHex() !== 0;
}

function patternOf(material: THREE.MeshStandardMaterial): SurfaceName | undefined {
  return PATTERNED[material.name];
}

/** Two parts with the same key can be one mesh. */
function finishKey(material: THREE.MeshStandardMaterial): string {
  const { map, roughness, metalness } = material;
  const light = glows(material)
    ? `${material.emissive.getHexString()}*${String(material.emissiveIntensity)}`
    : "";
  return [
    patternOf(material) ?? map?.uuid ?? "",
    snap(roughness).toFixed(1),
    metalness > METAL_CUTOFF ? "metal" : "",
    light,
  ].join("|");
}

function sharedFinish(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const pattern = patternOf(material);
  return new THREE.MeshStandardMaterial({
    map: pattern === undefined ? material.map : surfaceTexture(pattern),
    vertexColors: true,
    roughness: snap(material.roughness),
    metalness: material.metalness > METAL_CUTOFF ? 1 : 0,
    emissive: glows(material) ? material.emissive : 0,
    emissiveIntensity: material.emissiveIntensity,
  });
}

/** A plain float copy: the files are packed small, and packed corners cannot be moved about or joined. */
function unpacked(
  source: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  size: number,
): THREE.BufferAttribute {
  const values = new Float32Array(source.count * size);
  for (let i = 0; i < source.count; i += 1) {
    for (let k = 0; k < size; k += 1) {
      values[i * size + k] = source.getComponent(i, k);
    }
  }
  return new THREE.BufferAttribute(values, size);
}

/** The material's colour at every corner, times whatever the model has painted on that corner. */
export function cornerColors(
  source: THREE.BufferGeometry,
  color: THREE.Color,
): THREE.BufferAttribute {
  const { count } = source.getAttribute("position");
  const painted = source.hasAttribute("color") ? source.getAttribute("color") : null;
  const values = new Float32Array(count * POSITION_SIZE);
  const corner = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    corner.copy(color);
    if (painted !== null) {
      corner.r *= painted.getX(i);
      corner.g *= painted.getY(i);
      corner.b *= painted.getZ(i);
    }
    corner.toArray(values, i * POSITION_SIZE);
  }
  return new THREE.BufferAttribute(values, POSITION_SIZE);
}

/** The pattern laid flat across the top and folded down over the front edge, in real metres. */
function patternUvs(positions: THREE.BufferAttribute, tileMetres: number): THREE.BufferAttribute {
  const uv = new Float32Array(positions.count * UV_SIZE);
  for (let i = 0; i < positions.count; i += 1) {
    uv[i * UV_SIZE] = positions.getX(i) / tileMetres;
    uv[i * UV_SIZE + 1] = (positions.getY(i) - positions.getZ(i)) / tileMetres;
  }
  return new THREE.BufferAttribute(uv, UV_SIZE);
}

function uvsFor(
  source: THREE.BufferGeometry,
  positions: THREE.BufferAttribute,
  material: THREE.MeshStandardMaterial,
): THREE.BufferAttribute {
  const pattern = patternOf(material);
  if (pattern !== undefined) {
    return patternUvs(positions, SURFACES[pattern].tileMetres ?? 1);
  }
  const own = source.getAttribute("uv") as THREE.BufferAttribute | undefined;
  return own === undefined
    ? new THREE.BufferAttribute(new Float32Array(positions.count * UV_SIZE), UV_SIZE)
    : unpacked(own, UV_SIZE);
}

/** Parts the game paints itself keep only the pattern's own colours. */
function colorsFor(
  source: THREE.BufferGeometry,
  material: THREE.MeshStandardMaterial,
): THREE.BufferAttribute {
  return patternOf(material) === undefined
    ? cornerColors(source, material.color)
    : cornerColors(new THREE.BufferGeometry().copy(source).deleteAttribute("color"), WHITE);
}

/** One part of a model, moved into the house and ready to join others of its finish. */
function placedPart(
  mesh: THREE.Mesh,
  material: THREE.MeshStandardMaterial,
  at: THREE.Matrix4,
): THREE.BufferGeometry {
  const source = mesh.geometry;
  const part = new THREE.BufferGeometry();
  const positions = unpacked(source.getAttribute("position"), POSITION_SIZE);
  part.setAttribute("position", positions);
  part.setAttribute("normal", unpacked(source.getAttribute("normal"), POSITION_SIZE));
  part.setIndex(source.index ?? Array.from({ length: positions.count }, (_, i) => i));
  part.applyMatrix4(new THREE.Matrix4().multiplyMatrices(at, mesh.matrixWorld));
  part.setAttribute("color", colorsFor(source, material));
  part.setAttribute("uv", uvsFor(source, positions, material));
  return part;
}

function meshesOf(model: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  model.updateMatrixWorld(true);
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      meshes.push(child as THREE.Mesh);
    }
  });
  return meshes;
}

function addTo(buckets: Map<string, Bucket>, mesh: THREE.Mesh, at: THREE.Matrix4): void {
  const material = mesh.material as THREE.MeshStandardMaterial;
  const key = finishKey(material);
  const bucket = buckets.get(key) ?? { material: sharedFinish(material), parts: [] };
  bucket.parts.push(placedPart(mesh, material, at));
  buckets.set(key, bucket);
}

function joined(bucket: Bucket): THREE.Mesh {
  const mesh = new THREE.Mesh(mergeGeometries(bucket.parts), bucket.material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function propFile(name: string): string {
  return `house/${name}.glb`;
}

export async function loadProp(name: string): Promise<THREE.Object3D> {
  const gltf = await loadGltf(propFile(name));
  return gltf.scene;
}

/** Every placed model in the house, as one group of joined meshes. */
export async function buildProps(placements: readonly Placement[]): Promise<THREE.Group> {
  const models = await Promise.all(placements.map((item) => loadProp(item.prop)));
  const buckets = new Map<string, Bucket>();
  placements.forEach((item, i) => {
    const model = models[i];
    if (model !== undefined) {
      meshesOf(model).forEach((mesh) => {
        addTo(buckets, mesh, item.at);
      });
    }
  });
  const group = new THREE.Group();
  group.add(...[...buckets.values()].map(joined));
  return group;
}

/** One model as a single object that can move on its own (a mug, a treat). */
export async function loosePiece(name: string): Promise<THREE.Group> {
  return buildProps([{ prop: name, at: new THREE.Matrix4() }]);
}
