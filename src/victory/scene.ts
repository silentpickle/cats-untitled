import type * as THREE from "three";
import type { CatView } from "../render/catView";
import type { CatId } from "../sim/types";
import type { Cue } from "./script";
import type { Shot } from "./shot";

/** One little film. `clock` is seconds since it started; it runs until the players move on. */
export interface Scene {
  readonly star: CatId;
  /** Things that are only in the house while this scene plays. */
  readonly set: THREE.Object3D;
  readonly cues: readonly Cue[];
  /** Seconds the winner purrs for, from the start. */
  readonly purrSeconds: number;
  shot(clock: number): Shot;
  act(cat: CatView, clock: number, dt: number): void;
}
