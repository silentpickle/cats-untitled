import type * as THREE from "three";
import type { CatId } from "../sim/types";

/** What a cat can be seen doing. Each is a clip of the same name in both cat models. */
export const POSES = [
  "idle",
  "sit",
  "groom",
  "walk",
  "run",
  "leap",
  "swat",
  "startled",
  "sprawl",
  "loaf",
] as const;

export type Pose = (typeof POSES)[number];

/** Clips only the victory scenes use. Each cat has its own, in its own model. */
export const ACTS = {
  brother: ["claim", "claim_hold", "perch_notice", "perch_hold"],
  sister: ["peek", "strut", "rub"],
} as const satisfies Record<CatId, readonly string[]>;

export type Act = (typeof ACTS)[CatId][number];
export type Clip = Pose | Act;

/** Clips that play through and hold their last frame; the rest loop. */
export const PLAYED_ONCE: ReadonlySet<Clip> = new Set<Clip>([
  "leap",
  "swat",
  "claim",
  "perch_notice",
  "peek",
]);

export function clipFor(clips: readonly THREE.AnimationClip[], name: Clip): THREE.AnimationClip {
  const clip = clips.find((candidate) => candidate.name === name);
  if (clip === undefined) {
    throw new Error(`cat model has no ${name} animation`);
  }
  return clip;
}

/** Seconds a cat with nothing to do stands before it sits, and sits before it starts to wash. */
const BOREDOM = { sit: 2.5, groom: 7, groomFor: 6 } as const;

/** What an unoccupied cat does after this long: stands, sits, washes, then sits and washes by turns. */
export function restingPose(idleSeconds: number): Pose {
  if (idleSeconds < BOREDOM.sit) {
    return "idle";
  }
  const cycle = BOREDOM.groom + BOREDOM.groomFor;
  return (idleSeconds - BOREDOM.sit) % cycle < BOREDOM.groom ? "sit" : "groom";
}
