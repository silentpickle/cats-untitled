import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { Rect } from "../sim/types";

const HALF = 0.5;

/** Late-afternoon light: a low warm sun from the front left, cool sky filling the shadows. */
const LIGHT = {
  sky: 0xe8edf8,
  ground: 0xa08468,
  fill: 0.75,
  sun: 0xffdcae,
  sunIntensity: 2.3,
  sunHeight: 12,
  sunOffsetX: -6.5,
  sunOffsetZ: 6,
  /** Soft room reflections, so varnish, tile and fur have something to shine with. */
  roomIntensity: 0.38,
  roomBlur: 0.04,
} as const;

const SHADOW = { margin: 2, far: 40, bias: -0.0004, normalBias: 0.045, radius: 3.5 } as const;

function makeSun(bounds: Rect, mapSize: number): THREE.DirectionalLight {
  const centerX = (bounds.minX + bounds.maxX) * HALF;
  const centerZ = (bounds.minZ + bounds.maxZ) * HALF;
  const reach = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) * HALF;
  const sun = new THREE.DirectionalLight(LIGHT.sun, LIGHT.sunIntensity);
  sun.position.set(centerX + LIGHT.sunOffsetX, LIGHT.sunHeight, centerZ + LIGHT.sunOffsetZ);
  sun.target.position.set(centerX, 0, centerZ);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  sun.shadow.bias = SHADOW.bias;
  sun.shadow.normalBias = SHADOW.normalBias;
  sun.shadow.radius = SHADOW.radius;
  const cam = sun.shadow.camera;
  cam.left = -reach - SHADOW.margin;
  cam.right = reach + SHADOW.margin;
  cam.top = reach + SHADOW.margin;
  cam.bottom = -reach - SHADOW.margin;
  cam.far = SHADOW.far;
  return sun;
}

function roomReflections(renderer: THREE.WebGLRenderer): THREE.Texture {
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const { texture } = generator.fromScene(room, LIGHT.roomBlur);
  room.dispose();
  generator.dispose();
  return texture;
}

export function lightScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  bounds: Rect,
  shadowMapSize: number,
): void {
  scene.environment = roomReflections(renderer);
  scene.environmentIntensity = LIGHT.roomIntensity;
  const sun = makeSun(bounds, shadowMapSize);
  scene.add(new THREE.HemisphereLight(LIGHT.sky, LIGHT.ground, LIGHT.fill), sun, sun.target);
}
