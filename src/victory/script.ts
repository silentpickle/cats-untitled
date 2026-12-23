import type { SoundName } from "../audio";
import type { Clip } from "../render/catClips";
import type { CatId, GameState } from "../sim/types";

/** The little films shown to the winner: two for each cat. */
export const SCENE_NAMES = ["tuna", "sparrow", "peek", "bathroom"] as const;
export type SceneName = (typeof SCENE_NAMES)[number];

const SCENES_FOR: Record<CatId, readonly [SceneName, SceneName]> = {
  brother: ["tuna", "sparrow"],
  sister: ["peek", "bathroom"],
};
const TWO = 2;

/**
 * Which of the winner's two scenes to show. Read off the final score, so two players online see the same one
 * without anything extra crossing the wire.
 */
export function sceneFor(state: GameState, winner: CatId): SceneName {
  const [even, odd] = SCENES_FOR[winner];
  return Math.floor(state.cats[winner].score) % TWO === 0 ? even : odd;
}

/** From this second on, the cat plays this clip. */
export interface Beat {
  readonly at: number;
  readonly clip: Clip;
}

/** The clip in play at a moment: the last beat already reached. */
export function clipAt(beats: readonly [Beat, ...Beat[]], clock: number): Clip {
  return beats.reduce((now, beat) => (beat.at <= clock ? beat : now), beats[0]).clip;
}

export interface Cue {
  readonly at: number;
  readonly sound: SoundName;
}

/** The sounds due after `from`, up to and including `to`. */
export function soundsBetween(cues: readonly Cue[], from: number, to: number): SoundName[] {
  return cues.filter((cue) => cue.at > from && cue.at <= to).map((cue) => cue.sound);
}

/** 0 before `start`, 1 after `start + seconds`, and an eased slide between. */
export function progress(clock: number, start: number, seconds: number): number {
  const done = Math.min(1, Math.max(0, (clock - start) / seconds));
  return done * done * (SMOOTH.three - SMOOTH.two * done);
}

const SMOOTH = { three: 3, two: 2 } as const;
