import { planWalk, walkInput, type NavGrid, type WalkGoal } from "../sim";
import type { CatId, CatInput, CatState, Vec2 } from "../sim/types";
import type { Keyboard } from "./keyboard";
import type { AbilityButton } from "./pointer";

/**
 * Turns the player's keys, taps and ability button into one cat's input.
 * Why: docs/DESIGN.md#tap-to-move
 */
export class PlayerControl {
  private goal: WalkGoal | null = null;

  constructor(
    private readonly keyboard: Keyboard,
    private readonly ability: AbilityButton,
    private readonly navs: Readonly<Record<CatId, NavGrid>>,
    /** Marks where the cat is headed, or clears the mark. */
    private readonly showGoal: (target: Vec2 | null) => void,
  ) {}

  /** A round starts: nothing pressed or tapped before it counts. */
  begin(cat: CatId): void {
    this.keyboard.forgetPress();
    this.ability.label(cat === "brother" ? "Swat" : "Stealth", cat);
    this.clearGoal();
  }

  end(): void {
    this.ability.hide();
    this.clearGoal();
  }

  /** Sends the cat to a tapped spot, or as near to it as the cat can get. */
  walkTo(cat: CatState, spot: Vec2): void {
    this.goal = planWalk(this.navs[cat.id], cat.pos, spot) ?? null;
    this.showGoal(this.goal?.target ?? null);
  }

  input(cat: CatState): CatInput {
    const key = this.keyboard.takePress();
    const button = this.ability.takePress();
    const ability = key || button;
    return { move: this.move(cat), swat: ability, stealth: ability };
  }

  private clearGoal(): void {
    this.goal = null;
    this.showGoal(null);
  }

  /** Keys first, then the tapped goal, until the cat arrives or is swatted. */
  private move(cat: CatState): Vec2 {
    if (cat.stunnedFor > 0 || cat.fleeFor > 0) {
      this.clearGoal();
    }
    const keys = this.keyboard.move();
    if (keys.x !== 0 || keys.z !== 0) {
      this.clearGoal();
      return keys;
    }
    if (this.goal === null) {
      return keys;
    }
    const move = walkInput(this.navs[cat.id], this.goal, cat.pos);
    if (move.x === 0 && move.z === 0) {
      this.clearGoal();
    }
    return move;
  }
}
