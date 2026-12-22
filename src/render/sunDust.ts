import * as THREE from "three";
import type { Rect } from "../sim/types";
import { between, seeded } from "./canvasKit";
import { NO_CONTACT_SHADOW } from "./effects";
import { softDotTexture } from "./pawRing";

/** Specks turning over in the sunbeam. */
const DUST = {
  count: 70,
  seed: 7,
  top: 1.7,
  size: 0.035,
  color: 0xffe2a8,
  opacity: 0.75,
  risePerSecond: 0.035,
  sway: 0.09,
  swayRate: 0.5,
} as const;

export class SunDust {
  readonly object: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly home: readonly THREE.Vector3[];
  private readonly at: THREE.BufferAttribute;
  private clock = 0;

  constructor(patch: Rect) {
    const rand = seeded(DUST.seed);
    this.home = Array.from(
      { length: DUST.count },
      () =>
        new THREE.Vector3(
          between(rand, patch.minX, patch.maxX),
          between(rand, 0, DUST.top),
          between(rand, patch.minZ, patch.maxZ),
        ),
    );
    const geometry = new THREE.BufferGeometry().setFromPoints([...this.home]);
    this.at = geometry.getAttribute("position") as THREE.BufferAttribute;
    this.object = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        map: softDotTexture(),
        color: DUST.color,
        size: DUST.size,
        opacity: DUST.opacity,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.object.frustumCulled = false;
    this.object.userData[NO_CONTACT_SHADOW] = true;
  }

  update(dt: number): void {
    this.clock += dt;
    this.home.forEach((home, i) => {
      const phase = this.clock * DUST.swayRate + i;
      const height = (home.y + this.clock * DUST.risePerSecond) % DUST.top;
      this.at.setXYZ(
        i,
        home.x + Math.sin(phase) * DUST.sway,
        height,
        home.z + Math.cos(phase) * DUST.sway,
      );
    });
    this.at.needsUpdate = true;
  }
}
