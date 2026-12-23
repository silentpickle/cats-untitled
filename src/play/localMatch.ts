import { aiInput, createGame, step, type NavGrid } from "../sim";
import { IDLE_INPUT } from "../sim/stateOps";
import type {
  CatId,
  CatInput,
  GameEvent,
  GameState,
  Inputs,
  Settings,
  WorldDef,
} from "../sim/types";

const STEPS_PER_SECOND = 60;
export const SIM_STEP = 1 / STEPS_PER_SECOND;

/**
 * One round being played, whoever runs it. `advance` is called once per drawn frame with the frame's
 * length and a way to read this player's input; it returns the events that happened.
 */
export interface Match {
  readonly state: GameState;
  advance(dt: number, mine: () => CatInput): readonly GameEvent[];
}

/** Where the other cat's input comes from: the computer, or a friend over the network. */
export type RivalInput = (state: GameState) => CatInput;

export function otherCat(cat: CatId): CatId {
  return cat === "brother" ? "sister" : "brother";
}

function justClaimed(state: GameState, cat: CatId): boolean {
  return state.events.some((event) => event.kind === "captured" && event.by === cat);
}

/**
 * The computer plays the other cat for one round, dozing for a while after each claim so a person can
 * keep up. Why: docs/DESIGN.md#a-beatable-computer
 */
export function computerRival(
  world: WorldDef,
  settings: Settings,
  navs: Readonly<Record<CatId, NavGrid>>,
  rival: CatId,
): RivalInput {
  const nap = settings.cats[rival].computerNapSeconds;
  /** The round clock when it wakes; it is asleep while the clock reads more than this. */
  let wakesAt = Infinity;
  return (state) => {
    if (justClaimed(state, rival)) wakesAt = state.timeLeft - nap;
    const asleep = state.timeLeft > wakesAt;
    return asleep ? IDLE_INPUT : aiInput(state, rival, world, settings, navs[rival]);
  };
}

/** Runs the rules in this page at a fixed 60 steps a second, carrying spare frame time over. */
export class LocalMatch implements Match {
  private current: GameState;
  private leftover = 0;

  constructor(
    private readonly world: WorldDef,
    private readonly settings: Settings,
    private readonly player: CatId,
    private readonly rival: RivalInput,
  ) {
    this.current = createGame(world, settings);
  }

  get state(): GameState {
    return this.current;
  }

  advance(dt: number, mine: () => CatInput): readonly GameEvent[] {
    const events: GameEvent[] = [];
    this.leftover += dt;
    while (this.leftover >= SIM_STEP) {
      this.leftover -= SIM_STEP;
      events.push(...this.stepOnce(mine()));
    }
    return events;
  }

  /** Play-testing aid: runs the rules ahead with a fixed input instead of waiting for real time. */
  fastForward(seconds: number, input: CatInput): readonly GameEvent[] {
    const events: GameEvent[] = [];
    const steps = Math.round(seconds / SIM_STEP);
    for (let i = 0; i < steps; i += 1) {
      events.push(...this.stepOnce(input));
    }
    return events;
  }

  private stepOnce(mine: CatInput): readonly GameEvent[] {
    const theirs = this.rival(this.current);
    const inputs: Inputs =
      this.player === "brother"
        ? { brother: mine, sister: theirs }
        : { brother: theirs, sister: mine };
    this.current = step(this.current, inputs, SIM_STEP, this.world, this.settings);
    return this.current.events;
  }
}
