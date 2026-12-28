import * as THREE from "three";
import type { CatView, Stand } from "../render/catView";
import type { Scene } from "./scene";
import { clipAt, progress, type Beat, type Cue } from "./script";
import { blend, type Shot } from "./shot";
import { Sparrow } from "./sparrow";

/** Out on the patio, seen through the open half of the sliding door. */
const STAND: Stand = { x: 2, y: 0, z: -0.85, facing: 0.12 };

const TIMES = { notice: 0.7, landed: 1.9, hold: 2.3, push: 5 } as const;
const BEATS: readonly [Beat, ...Beat[]] = [
  { at: 0, clip: "sit" },
  { at: TIMES.notice, clip: "perch_notice" },
  { at: TIMES.hold, clip: "perch_hold" },
];
const CHIRPS = { second: 3.4, third: 6.3 } as const;

/** Where the flight in starts, and the top of its curve, from the landing spot. */
const FLIGHT = {
  from: { x: 1.5, y: 0.85, z: 0.35 },
  over: { x: 0.45, y: 0.4, z: 0.3 },
  /** It faces the way it flies, then settles facing a little off to one side of the camera. */
  heading: -1.9,
  settled: 0.55,
} as const;

const WIDE: Shot = {
  eye: { x: 2, y: 1.35, z: 3.6 },
  look: { x: 2, y: 0.55, z: -0.85 },
  width: 1.3,
  height: 1.2,
  near: 3.92,
};
const CLOSE: Shot = {
  eye: { x: 2, y: 1.2, z: 3.6 },
  look: { x: 2, y: 0.52, z: -0.8 },
  width: 0.95,
  height: 1.02,
  near: 3.92,
};

/** A sparrow lands on Aragorn's head, and he bears it with dignity. */
export class SparrowScene implements Scene {
  readonly star = "brother";
  readonly purrSeconds = 0;
  readonly set: THREE.Object3D;
  readonly cues: readonly Cue[] = [
    { at: TIMES.landed, sound: "chirp" },
    { at: CHIRPS.second, sound: "chirp" },
    { at: CHIRPS.third, sound: "chirp" },
  ];
  private readonly crown = new THREE.Vector3();
  private readonly over = new THREE.Vector3();
  private readonly start = new THREE.Vector3();

  private constructor(private readonly bird: Sparrow) {
    this.set = bird.object;
  }

  static async load(): Promise<SparrowScene> {
    return new SparrowScene(await Sparrow.load());
  }

  shot(clock: number): Shot {
    return blend(WIDE, CLOSE, progress(clock, TIMES.notice, TIMES.push));
  }

  act(cat: CatView, clock: number, dt: number): void {
    cat.perform(clipAt(BEATS, clock), STAND, dt);
    cat.crown(this.crown);
    if (clock < TIMES.landed) {
      this.flyIn(progress(clock, 0, TIMES.landed), clock);
      return;
    }
    this.bird.object.position.copy(this.crown);
    this.bird.object.rotation.y = FLIGHT.settled;
    this.bird.perch(clock - TIMES.landed, dt);
  }

  private flyIn(share: number, clock: number): void {
    const { position, rotation } = this.bird.object;
    this.start.copy(this.crown).add(FLIGHT.from);
    this.over.copy(this.crown).add(FLIGHT.over);
    // Two straight slides blended together make one curve that dips onto his head.
    this.start.lerp(this.over, share);
    this.over.lerp(this.crown, share);
    position.lerpVectors(this.start, this.over, share);
    rotation.y = FLIGHT.heading + (FLIGHT.settled - FLIGHT.heading) * share * share;
    this.bird.fly(clock);
  }
}
