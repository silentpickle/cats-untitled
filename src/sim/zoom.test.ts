import { describe, expect, it } from "vitest";
import { loadSettings } from "../config";
import { moveOneCat } from "./movement";
import { OPEN_WEST, TEST_SETTINGS, TEST_WORLD, WALL, quietGame } from "./testFixtures";
import { CAT_IDS, type CatState, type Settings, type Vec2 } from "./types";
import { ZERO } from "./geometry";
import { WALK_ARRIVE_METRES } from "./walkTo";

const DT = 0.125;
const WINDUP_STEPS = 4;
const BOOST = 2;
const HALF_WAY = 0.5;
const DIGITS = 9;
const STEPS_PER_SECOND = 60;
const SETTINGS: Settings = {
  ...TEST_SETTINGS,
  zoom: { windupSeconds: DT * WINDUP_STEPS, boost: BOOST },
};
const SPEED = SETTINGS.cats.brother.speed;
const EAST: Vec2 = { x: 1, z: 0 };
const WEST: Vec2 = { x: -1, z: 0 };

function cat(patch: Partial<CatState> = {}): CatState {
  return { ...quietGame().cats.brother, pos: OPEN_WEST, ...patch };
}

function move(from: CatState, direction: Vec2): CatState {
  return moveOneCat(from, direction, DT, TEST_WORLD, SETTINGS);
}

describe("zoomies", () => {
  it("first_step_plain_speed", () => {
    const next = move(cat(), WEST);
    expect(OPEN_WEST.x - next.pos.x).toBeCloseTo(SPEED * DT, DIGITS);
    expect(next.zoom).toBeCloseTo(1 / WINDUP_STEPS, DIGITS);
  });

  it("half_zoom_half_boost", () => {
    const next = move(cat({ zoom: HALF_WAY }), WEST);
    const pace = 1 + (BOOST - 1) * HALF_WAY;
    expect(OPEN_WEST.x - next.pos.x).toBeCloseTo(SPEED * pace * DT, DIGITS);
  });

  it("full_zoom_is_capped", () => {
    const next = move(cat({ zoom: 1 }), WEST);
    expect(OPEN_WEST.x - next.pos.x).toBeCloseTo(SPEED * BOOST * DT, DIGITS);
    expect(next.zoom).toBe(1);
  });

  it("stopping_loses_zoom", () => {
    expect(move(cat({ zoom: 1 }), ZERO).zoom).toBe(0);
  });

  it("hitting_wall_loses_zoom", () => {
    const against = { x: WALL.minX - SETTINGS.cats.brother.radius, z: OPEN_WEST.z };
    expect(move(cat({ pos: against, zoom: 1 }), EAST).zoom).toBe(0);
  });

  it("real_speed_never_overshoots_taps", () => {
    const { cats, zoom } = loadSettings().sim;
    for (const id of CAT_IDS) {
      expect((cats[id].speed * zoom.boost) / STEPS_PER_SECOND).toBeLessThan(WALK_ARRIVE_METRES);
    }
  });
});
