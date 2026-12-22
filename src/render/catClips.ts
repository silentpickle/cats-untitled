import * as THREE from "three";

export type Pose = "idle" | "walk" | "run" | "sprawl" | "loaf" | "startled" | "swat" | "leap";

const CLIP_NAME: Record<Pose, string> = {
  idle: "idle",
  walk: "walk",
  run: "run",
  sprawl: "sleep",
  loaf: "sleep",
  startled: "hit",
  swat: "attack",
  leap: "jump",
};

/** The part of the jump clip with the cat stretched out in the air, in frames. */
const AIRBORNE = { first: 11, last: 26, fps: 30 } as const;
/** The jump clip lifts the hips itself; the leap arc does that here, so this track is dropped. */
const HIP_LIFT = "Hips.position";

/** A loaf is the sleeping clip with the head left upright, so her shut eyes show from above. */
const HEAD_DOWN: readonly string[] = ["Neck.quaternion", "Head.quaternion"];

function headUp(sleep: THREE.AnimationClip): THREE.AnimationClip {
  const tracks = sleep.tracks.filter((track) => !HEAD_DOWN.includes(track.name));
  return new THREE.AnimationClip("loaf", sleep.duration, tracks);
}

function airborneOnly(jump: THREE.AnimationClip): THREE.AnimationClip {
  const { first, last, fps } = AIRBORNE;
  const air = THREE.AnimationUtils.subclip(jump, "leap", first, last, fps);
  air.tracks = air.tracks.filter((track) => track.name !== HIP_LIFT);
  return air;
}

const ADAPTED: Partial<Record<Pose, (clip: THREE.AnimationClip) => THREE.AnimationClip>> = {
  leap: airborneOnly,
  loaf: headUp,
};

export function clipFor(clips: readonly THREE.AnimationClip[], pose: Pose): THREE.AnimationClip {
  const clip = clips.find((candidate) => candidate.name === CLIP_NAME[pose]);
  if (clip === undefined) {
    throw new Error(`cat model has no ${CLIP_NAME[pose]} animation`);
  }
  return ADAPTED[pose]?.(clip) ?? clip;
}
