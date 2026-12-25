import type { CatId, GameState } from "./types";
import type { StepContext } from "./context";
import { countDown, withEvents } from "./stateOps";

/** Judged on whole points. Why: docs/DESIGN.md#simulation-rule-order */
function winnerOf(state: GameState): CatId | "tie" {
  const brother = Math.floor(state.cats.brother.score);
  const sister = Math.floor(state.cats.sister.score);
  if (brother === sister) return "tie";
  return brother > sister ? "brother" : "sister";
}

/** Rule: the round clock runs down; at zero the round is over. Runs last, after all scoring. */
export function tickRound(state: GameState, ctx: StepContext): GameState {
  const timeLeft = countDown(state.timeLeft, ctx.dt);
  if (timeLeft > 0) return { ...state, timeLeft };
  const finished: GameState = { ...state, timeLeft, phase: "finished" };
  return withEvents(finished, [{ kind: "round_over", winner: winnerOf(state) }]);
}
