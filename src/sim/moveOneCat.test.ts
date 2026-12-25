import { describe, expect, it } from "vitest";
import type { CatId, GameState, Vec2 } from "./types";
import type { StepContext } from "./context";
import { applyMovement, moveOneCat } from "./movement";
import {
  AGAINST_WALL,
  BESIDE_WALL,
  BOUNDS,
  COUCH,
  EAST,
  NORTH_OF_COUCH,
  OVERLONG_MOVE,
  SOUTH,
  SOUTH_EAST,
  TEST_SETTINGS,
  TEST_WORLD,
  WEST,
  inputs,
  quietGame,
  withCat,
} from "./testFixtures";

const DT = 0.1;
const LONG_DT = 1;
const FRAMES = 12;

const NEAR_WEST_EDGE: Vec2 = { x: BOUNDS.minX + 1, z: 3 };

interface Case {
  readonly name: string;
  readonly cat: CatId;
  readonly start: Vec2;
  readonly move: Vec2;
  readonly dt: number;
}

const CASES: readonly Case[] = [
  { name: "walks_into_wall", cat: "brother", start: AGAINST_WALL, move: EAST, dt: DT },
  { name: "slides_along_wall", cat: "brother", start: BESIDE_WALL, move: SOUTH_EAST, dt: DT },
  { name: "sister_under_couch", cat: "sister", start: NORTH_OF_COUCH, move: SOUTH, dt: DT },
  { name: "brother_stopped_by_couch", cat: "brother", start: NORTH_OF_COUCH, move: SOUTH, dt: DT },
  { name: "overlong_move_clamped", cat: "sister", start: BESIDE_WALL, move: OVERLONG_MOVE, dt: DT },
  { name: "long_step_to_bounds", cat: "brother", start: NEAR_WEST_EDGE, move: WEST, dt: LONG_DT },
];

function contextFor(id: CatId, move: Vec2, dt: number): StepContext {
  return { world: TEST_WORLD, settings: TEST_SETTINGS, dt, inputs: inputs({ [id]: { move } }) };
}

/** Runs the rule and the single-cat move side by side for several frames; they must never differ. */
function compareFrames(c: Case): void {
  let state: GameState = withCat(quietGame(), c.cat, { pos: c.start });
  let alone = state.cats[c.cat];
  for (let i = 0; i < FRAMES; i++) {
    state = applyMovement(state, contextFor(c.cat, c.move, c.dt));
    alone = moveOneCat(alone, c.move, c.dt, TEST_WORLD, TEST_SETTINGS);
    expect(alone).toEqual(state.cats[c.cat]);
  }
}

describe("moveOneCat", () => {
  it.each(CASES.map((c) => [c.name, c] as const))("matches_apply_movement %s", (_name, c) => {
    compareFrames(c);
  });

  it("sister_ends_past_couch", () => {
    let sister = withCat(quietGame(), "sister", { pos: NORTH_OF_COUCH }).cats.sister;
    for (let i = 0; i < FRAMES; i++) {
      sister = moveOneCat(sister, SOUTH, DT, TEST_WORLD, TEST_SETTINGS);
    }
    expect(sister.pos.z).toBeGreaterThan(COUCH.maxZ);
  });
});
