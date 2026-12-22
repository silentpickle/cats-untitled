import type * as THREE from "three";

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

/** Clips that play through and hold their last frame; the rest loop. */
export const PLAYED_ONCE: readonly Pose[] = ["leap", "swat"];

export function clipFor(clips: readonly THREE.AnimationClip[], pose: Pose): THREE.AnimationClip {
  const clip = clips.find((candidate) => candidate.name === pose);
  if (clip === undefined) {
    throw new Error(`cat model has no ${pose} animation`);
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
