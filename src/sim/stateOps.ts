import type { CatId, CatInput, CatState, GameEvent, GameState, Vec2 } from "./types";
import { CAT_IDS } from "./types";
import { ZERO, distance } from "./geometry";

export const IDLE_INPUT: CatInput = { move: ZERO, swat: false, stealth: false };

export function otherCat(id: CatId): CatId {
  return id === "brother" ? "sister" : "brother";
}

export function mapCats(state: GameState, fn: (cat: CatState) => CatState): GameState {
  return { ...state, cats: { brother: fn(state.cats.brother), sister: fn(state.cats.sister) } };
}

export function withCat(state: GameState, cat: CatState): GameState {
  return { ...state, cats: { ...state.cats, [cat.id]: cat } };
}

export function withEvents(state: GameState, events: readonly GameEvent[]): GameState {
  if (events.length === 0) return state;
  return { ...state, events: [...state.events, ...events] };
}

export function addScore(cat: CatState, amount: number): CatState {
  return amount === 0 ? cat : { ...cat, score: cat.score + amount };
}

/** A timer after `dt` seconds, never below zero. */
export function countDown(value: number, dt: number): number {
  return Math.max(0, value - dt);
}

/** The non-stunned cat within `radius` that is nearest `pos`; the brother wins an exact tie. */
export function nearestCatInReach(state: GameState, pos: Vec2, radius: number): CatId | undefined {
  const reach = (id: CatId): number => distance(state.cats[id].pos, pos);
  const eligible = CAT_IDS.filter((id) => state.cats[id].stunnedFor === 0 && reach(id) <= radius);
  return [...eligible].sort((a, b) => reach(a) - reach(b))[0];
}
