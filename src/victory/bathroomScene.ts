import type * as THREE from "three";
import type { CatView, Stand } from "../render/catView";
import { loadProp } from "../render/props";
import { frontPage } from "./labels";
import { paint } from "./paint";
import { Route } from "./route";
import type { Scene } from "./scene";
import { progress, type Cue } from "./script";
import { blend, type Shot } from "./shot";

const HALF = 0.5;
/** On the primary bathroom's toilet, facing the sink. */
const READER = { x: 10.24, y: 0.02, z: 4.8, facing: Math.PI * HALF } as const;

/** In from the bedroom, through the door, up to the reader's knees. */
const ROUTE = new Route([
  { x: 10.5, z: 2.3 },
  { x: 10.66, z: 2.9 },
  { x: 10.78, z: 3.6 },
  { x: 10.8, z: 4.31 },
]);
const RUB: Stand = { x: 10.8, y: 0, z: 4.31, facing: 0 };

/** `metresPerSecond` is the pace the strut clip's feet are made for, at her size in the game. */
const WALK = { from: 0.3, metresPerSecond: 0.593 } as const;
const ARRIVES = WALK.from + ROUTE.metres / WALK.metresPerSecond;
const PURR_SECONDS = 20;

const WIDE: Shot = {
  eye: { x: 11, y: 1.25, z: 9.4 },
  look: { x: 10.4, y: 0.52, z: 4.3 },
  width: 1.3,
  height: 1.05,
  near: 4.12,
};
const CLOSE: Shot = {
  eye: { x: 11, y: 1.05, z: 9.4 },
  look: { x: 10.44, y: 0.46, z: 4.4 },
  width: 1.05,
  height: 0.92,
  near: 4.12,
};

/** Arwen strolls in, purring, on somebody who had hoped to be alone. */
export class BathroomScene implements Scene {
  readonly star = "sister";
  readonly purrSeconds = PURR_SECONDS;
  readonly cues: readonly Cue[] = [{ at: ARRIVES, sound: "meow_sister" }];

  private constructor(readonly set: THREE.Object3D) {
    set.position.set(READER.x, READER.y, READER.z);
    set.rotation.y = READER.facing;
  }

  static async load(): Promise<BathroomScene> {
    const reader = await loadProp("seated_reader");
    paint(reader, "newsprint", frontPage());
    return new BathroomScene(reader);
  }

  shot(clock: number): Shot {
    return blend(WIDE, CLOSE, progress(clock, WALK.from, ARRIVES));
  }

  act(cat: CatView, clock: number, dt: number): void {
    // The rub clip leans to her left. The shin is on her right, so she plays the whole scene mirrored.
    cat.mirrored = true;
    if (clock >= ARRIVES) {
      cat.perform("rub", RUB, dt);
      return;
    }
    cat.perform("strut", ROUTE.at((clock - WALK.from) * WALK.metresPerSecond), dt);
  }
}
