import { describe, expect, it } from "vitest";
import { IDLE_INPUT, aiInput, buildNavs, createGame, otherCat } from "../sim";
import { GOLDEN_FILE, runLoopScenario, scenarioWorld } from "./loopScenario";
import { LocalMatch, SIM_STEP, computerRival } from "./localMatch";

describe("LocalMatch", () => {
  /** The pinned record was made with a rival that never naps. */
  it("reproduces the pinned solo loop for both cats", async () => {
    const { world, settings } = scenarioWorld();
    const navs = buildNavs(world, settings);
    const record = runLoopScenario((player) => {
      const rival = otherCat(player);
      return new LocalMatch(world, settings, player, (state) =>
        aiInput(state, rival, world, settings, navs[rival]),
      );
    });
    await expect(JSON.stringify(record, null, 1)).toMatchFileSnapshot(GOLDEN_FILE);
  });
});

describe("computerRival", () => {
  it("computer_naps_after_its_own_claim_only", () => {
    const { world, settings } = scenarioWorld();
    const navs = buildNavs(world, settings);
    const nap = settings.cats.sister.computerNapSeconds;
    const start = createGame(world, settings);
    const awake = aiInput(start, "sister", world, settings, navs.sister);
    expect(awake).not.toEqual(IDLE_INPUT);

    const rival = computerRival(world, settings, navs, "sister");
    const claimedBy = (by: "brother" | "sister") =>
      rival({ ...start, events: [{ kind: "captured", pointId: "couch", by }] });
    const after = (seconds: number) => rival({ ...start, timeLeft: start.timeLeft - seconds });

    expect(claimedBy("brother")).toEqual(awake);
    expect(claimedBy("sister")).toEqual(IDLE_INPUT);
    expect(after(nap - SIM_STEP)).toEqual(IDLE_INPUT);
    expect(after(nap)).toEqual(awake);
  });
});
