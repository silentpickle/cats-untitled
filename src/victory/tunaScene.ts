import type * as THREE from "three";
import type { CatView, Stand } from "../render/catView";
import { loadProp } from "../render/props";
import { tinLabel } from "./labels";
import { paint } from "./paint";
import type { Scene } from "./scene";
import { clipAt, progress, type Beat, type Cue } from "./script";
import { blend, type Shot } from "./shot";

/** The kitchen floor, seen from the laundry door. */
const STAND: Stand = { x: 1.6, y: 0, z: 5.6, facing: 0 };
/** Where the claim clip puts his paw down: the middle of the tin, from his own spot. */
const TIN = { x: 0.072, z: 0.489 } as const;

const TIMES = { claim: 0.9, planted: 2.1, hold: 2.7, push: 4.5 } as const;
const BEATS: readonly [Beat, ...Beat[]] = [
  { at: 0, clip: "sit" },
  { at: TIMES.claim, clip: "claim" },
  { at: TIMES.hold, clip: "claim_hold" },
];

const WIDE: Shot = {
  eye: { x: 1.75, y: 0.95, z: 9.5 },
  look: { x: 1.6, y: 0.4, z: 5.7 },
  width: 1.3,
  height: 1,
  near: 2.7,
};
const CLOSE: Shot = {
  eye: { x: 1.95, y: 0.62, z: 9.3 },
  look: { x: 1.65, y: 0.36, z: 5.75 },
  width: 0.85,
  height: 0.9,
  near: 2.6,
};

/** Aragorn plants a paw on a tin of hot pepper tuna, and it is his. */
export class TunaScene implements Scene {
  readonly star = "brother";
  readonly purrSeconds = 0;
  readonly cues: readonly Cue[] = [
    { at: TIMES.planted, sound: "capture" },
    { at: TIMES.hold, sound: "meow_brother" },
  ];

  private constructor(readonly set: THREE.Object3D) {
    set.position.set(STAND.x + TIN.x, STAND.y, STAND.z + TIN.z);
  }

  static async load(): Promise<TunaScene> {
    const tin = await loadProp("tuna_can");
    paint(tin, "label", tinLabel());
    return new TunaScene(tin);
  }

  shot(clock: number): Shot {
    return blend(WIDE, CLOSE, progress(clock, 0, TIMES.push));
  }

  act(cat: CatView, clock: number, dt: number): void {
    cat.perform(clipAt(BEATS, clock), STAND, dt);
  }
}
