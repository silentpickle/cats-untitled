import { describe, expect, it } from "vitest";
import { buildNavGrid } from "../sim";
import { CAT_IDS, type CatId, type Settings, type WorldDef } from "../sim/types";
import { scenarioWorld } from "./loopScenario";
import { LocalMatch, SIM_STEP, computerRival, otherCat } from "./localMatch";

/** The stand-in for a casual player: this long to get going again after each claim, and no abilities. */
const CASUAL_PAUSE_SECONDS = 3;
/** Metres the player's start is moved along x between rounds, so the result is not one lucky opening. */
const OPENING_SHIFTS: readonly number[] = [0, -1, 1];
/** The casual player's total as a share of the computer's: a real contest, not a walkover either way. */
const CLOSEST_LOSS = 0.8;
const BIGGEST_WIN = 1.4;

function withPause(settings: Settings, cat: CatId): Settings {
  const slow = { ...settings.cats[cat], computerNapSeconds: CASUAL_PAUSE_SECONDS };
  return { ...settings, cats: { ...settings.cats, [cat]: slow } };
}

function shifted(world: WorldDef, cat: CatId, dx: number): WorldDef {
  const at = world.spawn[cat];
  return { ...world, spawn: { ...world.spawn, [cat]: { ...at, x: at.x + dx } } };
}

function playRound(world: WorldDef, settings: Settings, player: CatId): Record<CatId, number> {
  const navs = {
    brother: buildNavGrid(world, "brother", settings),
    sister: buildNavGrid(world, "sister", settings),
  };
  const rival = computerRival(world, settings, navs, otherCat(player));
  const casual = computerRival(world, withPause(settings, player), navs, player);
  const match = new LocalMatch(world, settings, player, rival);
  while (match.state.phase === "playing") {
    match.advance(SIM_STEP, () => ({ ...casual(match.state), swat: false, stealth: false }));
  }
  const { brother, sister } = match.state.cats;
  return { brother: brother.score, sister: sister.score };
}

/** The player's total over all the openings, as a share of the computer's. */
function playerShare(player: CatId): number {
  const { world, settings } = scenarioWorld();
  const rounds = OPENING_SHIFTS.map((dx) =>
    playRound(shifted(world, player, dx), settings, player),
  );
  const total = (cat: CatId) => rounds.reduce((sum, r) => sum + r[cat], 0);
  return total(player) / total(otherCat(player));
}

/** Guards docs/DESIGN.md#a-beatable-computer. */
describe("the computer against a casual player", () => {
  const shares = CAT_IDS.map((player) => ({ player, share: playerShare(player) }));

  it.each(shares)("playing_$player_is_a_contest", ({ share }) => {
    expect(share).toBeGreaterThan(CLOSEST_LOSS);
    expect(share).toBeLessThan(BIGGEST_WIN);
  });
});
