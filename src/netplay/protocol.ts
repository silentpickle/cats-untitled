// What this game puts on the wire, on top of src/net's generic session.
import type { GuestSession, HostSession } from "../net";
import { isCatId, type CatId, type CatInput, type GameState } from "../sim/types";

/** Bump when GameState, CatInput or Welcome change shape: docs/multiplayer.md#design-choices-worth-keeping */
export const PROTOCOL_VERSION = 4;

/** Told to the guest on joining: which cat it plays. */
export interface Welcome {
  readonly cat: CatId;
}

export function decodeWelcome(raw: unknown): Welcome | null {
  if (typeof raw !== "object" || raw === null || !("cat" in raw)) {
    return null;
  }
  return isCatId(raw.cat) ? { cat: raw.cat } : null;
}

export type CatsHost = HostSession<GameState, CatInput>;
export type CatsGuest = GuestSession<GameState, CatInput, Welcome>;
