import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Keyboard } from "./keyboard";

/** Stands in for the browser's text box, which Node does not have. */
class FakeInput extends EventTarget {}

type Modifier = "ctrlKey" | "metaKey" | "altKey";

function setup() {
  const page = new EventTarget();
  const keyboard = new Keyboard(page as Window);
  /** Sends a key event and says whether the browser still gets to act on it. */
  const key = (
    type: "keydown" | "keyup",
    code: string,
    target: EventTarget = page,
    modifier?: Modifier,
  ): boolean => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { code }, modifier === undefined ? {} : { [modifier]: true });
    Object.defineProperty(event, "target", { value: target });
    page.dispatchEvent(event);
    return !event.defaultPrevented;
  };
  return { keyboard, key };
}

describe("Keyboard", () => {
  beforeEach(() => {
    vi.stubGlobal("HTMLInputElement", FakeInput);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("movement_keys_steer_and_do_not_scroll", () => {
    const { keyboard, key } = setup();
    expect(key("keydown", "KeyD")).toBe(false);
    expect(keyboard.move()).toEqual({ x: 1, z: 0 });
    key("keyup", "KeyD");
    expect(keyboard.move()).toEqual({ x: 0, z: 0 });
  });

  it("letters_typed_in_a_text_box_reach_it", () => {
    const { keyboard, key } = setup();
    expect(key("keydown", "KeyW", new FakeInput())).toBe(true);
    expect(keyboard.move()).toEqual({ x: 0, z: 0 });
  });

  it.each(["ctrlKey", "metaKey", "altKey"] as const)("shortcuts_with_%s_are_left_alone", (mod) => {
    const { keyboard, key } = setup();
    expect(key("keydown", "KeyA", undefined, mod)).toBe(true);
    expect(keyboard.move()).toEqual({ x: 0, z: 0 });
  });

  it("key_let_go_in_a_text_box_stops_the_cat", () => {
    const { keyboard, key } = setup();
    key("keydown", "KeyD");
    key("keyup", "KeyD", new FakeInput());
    expect(keyboard.move()).toEqual({ x: 0, z: 0 });
  });
});
