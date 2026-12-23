import * as THREE from "three";
import type { Stand } from "../render/catView";
import type { Vec2 } from "../sim/types";

const NEAR = 0.004;

/** A smooth way across the floor, walked by distance. */
export class Route {
  private readonly curve: THREE.CatmullRomCurve3;
  readonly metres: number;

  constructor(points: readonly Vec2[]) {
    this.curve = new THREE.CatmullRomCurve3(points.map((at) => new THREE.Vector3(at.x, 0, at.z)));
    this.metres = this.curve.getLength();
  }

  /** Where a cat is after this many metres, facing the way it goes; it stops at the end. */
  at(metres: number): Stand {
    const share = Math.min(1, Math.max(0, metres / this.metres));
    const spot = this.curve.getPointAt(share);
    const ahead = this.curve.getTangentAt(Math.min(1, share + NEAR));
    return { x: spot.x, y: 0, z: spot.z, facing: Math.atan2(ahead.x, ahead.z) };
  }
}
