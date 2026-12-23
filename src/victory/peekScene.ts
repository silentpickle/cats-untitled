import * as THREE from "three";
import type { CatView, Stand } from "../render/catView";
import { Route } from "./route";
import type { Scene } from "./scene";
import { progress, type Cue } from "./script";
import { blend, type Shot } from "./shot";

const HALF = 0.5;
/** On the floor on the far side of the big bed, facing it. */
const HIDDEN: Stand = { x: 10.43, y: 0, z: 0.62, facing: -Math.PI * HALF };

/** Seconds into each round of peeking. She waits out of sight before the first and after each dash. */
const TIMES = { peek: 0.6, freeze: 3.3, dash: 4.1, again: 7.6 } as const;
const DASH = { metresPerSecond: 3.9, turnSeconds: 0.12 } as const;

/** Out from the far side of the bed, across the open carpet and through the bathroom door. */
const ROUTE = new Route([
  { x: 10.5, z: 0.62 },
  { x: 10.5, z: 1.4 },
  { x: 10.4, z: 2.1 },
  { x: 10.5, z: 3 },
  { x: 10.55, z: 3.9 },
]);

const BED: Shot = {
  eye: { x: 4.4, y: 1.35, z: 2.3 },
  look: { x: 10, y: 0.56, z: 0.85 },
  width: 1.9,
  height: 1.05,
  near: 2.95,
};

/** The camera swings after her as she goes, and is back on the bed before she is. */
const DOOR: Shot = { ...BED, look: { x: 10, y: 0.5, z: 1.75 } };
const SWING = { after: 4.05, seconds: 0.65, back: 6.2, backSeconds: 1.1 } as const;

/** Arwen peeks over the bed, is seen, and is gone. Then she does it again. */
export class PeekScene implements Scene {
  readonly star = "sister";
  readonly purrSeconds = 0;
  readonly set = new THREE.Group();
  readonly cues: readonly Cue[] = [
    { at: TIMES.freeze, sound: "meow_sister" },
    { at: TIMES.dash, sound: "swat_miss" },
  ];

  shot(clock: number): Shot {
    const now = clock % TIMES.again;
    const gone = progress(now, SWING.after, SWING.seconds);
    const back = progress(now, SWING.back, SWING.backSeconds);
    return blend(BED, DOOR, gone - back);
  }

  act(cat: CatView, clock: number, dt: number): void {
    const now = clock % TIMES.again;
    if (now < TIMES.dash) {
      cat.object.visible = now >= TIMES.peek;
      cat.perform(now < TIMES.peek ? "sit" : "peek", HIDDEN, dt);
      return;
    }
    const run = (now - TIMES.dash) * DASH.metresPerSecond;
    cat.object.visible = run < ROUTE.metres;
    cat.perform("run", this.bolting(run, now - TIMES.dash), dt);
  }

  /** She whips round from facing the bed to facing the way out over the first few steps. */
  private bolting(run: number, seconds: number): Stand {
    const at = ROUTE.at(run);
    const turned = Math.min(1, seconds / DASH.turnSeconds);
    return { ...at, facing: HIDDEN.facing + (at.facing - HIDDEN.facing) * turned };
  }
}
