/**
 * Pins how the player steers, by running the whole game (src/main.ts) with the page and the 3D view faked
 * and comparing every frame with a golden record: keys, taps, the ability, and what drops a tapped goal.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { CatId, GameState, Vec2 } from "./sim/types";

const GOLDEN_FILE = "./__golden__/playerControls.json";
const MS_PER_SECOND = 1000;
const FRAMES_PER_SECOND = 60;
const FRAME_MS = MS_PER_SECOND / FRAMES_PER_SECOND;
const DIGITS = 4;
const LONGEST_WALK_FRAMES = 900;

/** Enough of a page element for the menus, the scoreboard and the canvas. */
class FakeElement extends EventTarget {
  hidden = false;
  disabled = false;
  open = false;
  value = "";
  textContent = "";
  className = "";
  readonly dataset: Record<string, string> = {};
  readonly classList = {
    add: () => undefined,
    remove: () => undefined,
    toggle: () => true,
    contains: () => false,
  };
  children: FakeElement[] = [];
  append(): void {
    // Nothing here is ever drawn.
  }
  replaceChildren(): void {
    // Nothing here is ever drawn.
  }
  setAttribute(): void {
    // Nothing here is ever drawn.
  }
  querySelectorAll(): readonly FakeElement[] {
    return this.children;
  }
}

const page = vi.hoisted(() => ({
  elements: new Map<string, unknown>(),
  goal: null as { x: number; z: number } | null,
}));

function fake(id: string): FakeElement {
  const found = page.elements.get(id) ?? new FakeElement();
  page.elements.set(id, found);
  return found as FakeElement;
}

vi.mock("./ui/dom", () => ({ element: (id: string) => fake(id) }));
vi.mock("./render/stage", () => ({
  createStage: () => ({
    renderer: { domElement: fake("stage") },
    scene: { add: () => undefined },
    camera: {},
    resize: () => undefined,
    render: () => undefined,
    warmUp: () => undefined,
    onQuality: () => undefined,
  }),
}));
vi.mock("./render/houseView", () => ({
  buildHouse: () => Promise.resolve({ object: {}, update: () => undefined }),
}));
vi.mock("./render/catView", () => {
  const view = { object: {}, update: () => undefined, playSwat: () => undefined };
  return { loadCatViews: () => Promise.resolve({ brother: view, sister: view }) };
});
vi.mock("./render/birdView", () => ({
  BirdView: class {
    readonly object = {};
    readonly update = () => undefined;
  },
}));
vi.mock("./render/knockableViews", () => ({
  KnockableViews: {
    load: () => Promise.resolve({ object: {}, update: () => undefined }),
  },
}));
vi.mock("./render/followCamera", () => ({
  FollowCamera: class {
    readonly update = () => undefined;
  },
}));
vi.mock("./render/markers", () => ({
  Markers: {
    load: () =>
      Promise.resolve({
        object: {},
        update: () => undefined,
        setGoal: (goal: Vec2 | null) => {
          page.goal = goal;
        },
      }),
  },
}));
vi.mock("./victory/show", () => ({
  VictoryShow: {
    load: () =>
      Promise.resolve({
        object: {},
        playing: false,
        begin: () => undefined,
        end: () => undefined,
        update: () => null,
      }),
  },
}));
/** The screen is the floor seen from straight above: a tap at (x, y) lands on floor spot (x, z). */
vi.mock("./render/groundPicker", () => ({
  sightLine: (_camera: unknown, _canvas: unknown, x: number, z: number) => () => ({ x, z }),
}));

let nextFrame: (time: number) => void = () => undefined;
let now = 0;
const browser = Object.assign(new EventTarget(), {
  location: { href: "https://example.test/", pathname: "/" },
  matchMedia: () => ({ matches: false }),
  setTimeout: () => 0,
  clearTimeout: () => undefined,
});

function state(): GameState {
  const game = (browser as { catsGame?: Window["catsGame"] }).catsGame;
  if (game === undefined) throw new Error("the game has not started");
  return game.snapshot().state;
}

interface FrameRecord {
  readonly at: readonly [number, number];
  readonly goal: readonly [number, number] | null;
  readonly swatCooldown: number;
  readonly stealthCooldown: number;
}

function round(value: number): number {
  return Number(value.toFixed(DIGITS));
}

function pair(spot: Vec2): readonly [number, number] {
  return [round(spot.x), round(spot.z)];
}

/** Draws `count` frames and records the cat after each. */
function frames(cat: CatId, count: number): FrameRecord[] {
  return Array.from({ length: count }, () => {
    now += FRAME_MS;
    nextFrame(now);
    const me = state().cats[cat];
    return {
      at: pair(me.pos),
      goal: page.goal === null ? null : pair(page.goal),
      swatCooldown: round(me.swatCooldown),
      stealthCooldown: round(me.stealthCooldown),
    };
  });
}

function framesUntil(cat: CatId, done: () => boolean, each: () => void = () => undefined) {
  const seen: FrameRecord[] = [];
  while (!done()) {
    if (seen.length > LONGEST_WALK_FRAMES) throw new Error("it never happened");
    each();
    seen.push(...frames(cat, 1));
  }
  return seen;
}

function key(type: "keydown" | "keyup", code: string): void {
  browser.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }));
}

function pointer(id: string, type: string, spot: Vec2 = { x: 0, z: 0 }): void {
  const at = { isPrimary: true, clientX: spot.x, clientY: spot.z };
  fake(id).dispatchEvent(Object.assign(new Event(type, { cancelable: true }), at));
}

function tap(spot: Vec2): void {
  pointer("stage", "pointerdown", spot);
  pointer("stage", "pointerup", spot);
}

function play(cat: CatId): void {
  fake(`pick-${cat}`).dispatchEvent(new Event("click"));
}

const OPEN_FLOOR: Vec2 = { x: 4.4, z: 3.6 };
const BESIDE_FIREPLACE_RING: Vec2 = { x: 5.1, z: 1.2 };
const INSIDE_THE_BATHTUB: Vec2 = { x: 10.5, z: 5.9 };
const SHORT = 12;
const LONG = 40;
const WHOLE_ROUND_SECONDS = 200;

const SCENARIOS: Readonly<Record<string, () => readonly FrameRecord[]>> = {
  keys_steer_and_let_go: () => {
    play("brother");
    key("keydown", "KeyA");
    const walking = frames("brother", LONG);
    key("keyup", "KeyA");
    return [...walking, ...frames("brother", SHORT)];
  },
  tap_walks_there_and_stops: () => {
    play("brother");
    tap(OPEN_FLOOR);
    return [...framesUntil("brother", () => page.goal === null), ...frames("brother", SHORT)];
  },
  tap_near_a_ring_goes_to_its_centre: () => {
    play("brother");
    tap(BESIDE_FIREPLACE_RING);
    return framesUntil("brother", () => page.goal === null);
  },
  tap_inside_furniture_goes_beside_it: () => {
    play("brother");
    tap(INSIDE_THE_BATHTUB);
    return frames("brother", LONG);
  },
  key_cancels_a_tapped_goal: () => {
    play("brother");
    tap(OPEN_FLOOR);
    const walking = frames("brother", SHORT);
    key("keydown", "ArrowDown");
    const turned = frames("brother", SHORT);
    key("keyup", "ArrowDown");
    const waiting = frames("brother", SHORT);
    tap(OPEN_FLOOR);
    key("keydown", "ArrowLeft");
    const left = frames("brother", SHORT);
    key("keyup", "ArrowLeft");
    return [...walking, ...turned, ...waiting, ...left, ...frames("brother", SHORT)];
  },
  swat_drops_the_goal: () => {
    play("sister");
    const chased = framesUntil(
      "sister",
      () => state().cats.sister.stunnedFor > 0,
      () => {
        tap(state().cats.brother.pos);
      },
    );
    const left = frames("sister", SHORT);
    const recovered = (): boolean => {
      const { stunnedFor, fleeFor } = state().cats.sister;
      return stunnedFor === 0 && fleeFor === 0;
    };
    const insisting = framesUntil("sister", recovered, () => {
      tap(OPEN_FLOOR);
    });
    return [...chased, ...left, ...insisting, ...frames("sister", SHORT)];
  },
  ability_key_and_button_both_work: () => {
    play("sister");
    key("keydown", "Space");
    key("keyup", "Space");
    const byKey = frames("sister", SHORT);
    play("brother");
    pointer("swat-button", "pointerdown");
    pointer("swat-button", "pointerup");
    return [...byKey, ...frames("brother", SHORT)];
  },
  new_round_forgets_the_goal_and_the_tap: () => {
    play("brother");
    tap(OPEN_FLOOR);
    key("keydown", "Space");
    key("keyup", "Space");
    play("brother");
    return frames("brother", SHORT);
  },
  tap_after_the_round_does_nothing: () => {
    play("brother");
    const idle = { move: { x: 0, z: 0 }, swat: false, stealth: false };
    window.catsGame?.fastForward(WHOLE_ROUND_SECONDS, idle);
    tap(OPEN_FLOOR);
    return frames("brother", SHORT);
  },
};

describe("steering the cat", () => {
  beforeAll(async () => {
    const kinds = ["", "Button", "Input", "Form", "UList", "Details", "Canvas"];
    for (const kind of kinds) vi.stubGlobal(`HTML${kind}Element`, FakeElement);
    vi.stubGlobal("window", browser);
    vi.stubGlobal("document", { createElement: () => new FakeElement() });
    vi.stubGlobal("ResizeObserver", FakeObserver);
    vi.stubGlobal("requestAnimationFrame", (draw: (time: number) => void) => {
      nextFrame = draw;
    });
    const buttons = (["brother", "sister"] as const).map((cat) => {
      const button = fake(`pick-${cat}`);
      button.dataset.cat = cat;
      return button;
    });
    fake("select").children = buttons;
    await import("./main");
    await vi.waitFor(() => {
      nextFrame(now);
      expect(window.catsGame).toBeDefined();
    });
  });

  it("tap_on_the_menu_does_nothing", () => {
    tap(OPEN_FLOOR);
    expect(page.goal).toBeNull();
  });

  it("every_scenario_matches_the_golden_record", async () => {
    const record = Object.entries(SCENARIOS).map(([name, run]) => {
      const lines = run().map((frame) => JSON.stringify(frame));
      return `"${name}": [\n${lines.join(",\n")}\n]`;
    });
    await expect(`{\n${record.join(",\n")}\n}\n`).toMatchFileSnapshot(GOLDEN_FILE);
  });
});

class FakeObserver {
  observe(): void {
    // The fake stage never changes size.
  }
}
