import { beforeEach, describe, expect, test, vi } from "vitest";

const joinRoom = vi.fn();

vi.mock("trystero", () => ({
  joinRoom,
  getRelaySockets: () => ({}),
}));

const { trysteroJoiner } = await import("./trysteroRoom");

const BASE = {
  appId: "cats-untitled",
  password: "cats-untitled-house",
  relayUrls: ["wss://relay.example"],
  passive: false,
} as const;

function fakeRoom(): object {
  return {
    makeAction: vi.fn(),
    onError: vi.fn(),
    onPeerJoin: vi.fn(() => () => undefined),
    onPeerLeave: vi.fn(() => () => undefined),
    leave: vi.fn(() => Promise.resolve()),
  };
}

function configPassed(): unknown {
  const call = joinRoom.mock.calls[0] as [unknown, unknown] | undefined;
  return call?.[0];
}

describe("trysteroJoiner", () => {
  beforeEach(() => {
    joinRoom.mockReset();
    joinRoom.mockImplementation(fakeRoom);
  });

  test("the room is joined with the app id, password, relays and announcing mode", () => {
    trysteroJoiner(BASE)("K7QX");
    expect(joinRoom).toHaveBeenCalledOnce();
    const [config, code] = joinRoom.mock.calls[0] as [unknown, unknown];
    expect(code).toBe("K7QX");
    expect(config).toEqual({
      appId: "cats-untitled",
      password: "cats-untitled-house",
      passive: false,
      relayConfig: { urls: ["wss://relay.example"] },
    });
  });

  test("a passive joiner asks Trystero for a passive room", () => {
    trysteroJoiner({ ...BASE, passive: true })("K7QX");
    expect(configPassed()).toMatchObject({ passive: true });
  });

  test("no relays leaves Trystero's own list", () => {
    trysteroJoiner({ ...BASE, relayUrls: [] })("K7QX");
    expect(configPassed()).not.toHaveProperty("relayConfig");
  });

  test("STUN servers replace Trystero's ICE defaults", () => {
    const stun = [{ urls: "stun:stun.example:3478" }];
    trysteroJoiner({ ...BASE, stun })("K7QX");
    expect(configPassed()).toMatchObject({ rtcConfig: { iceServers: stun } });
  });

  test("TURN servers are passed on when given without STUN", () => {
    const turn = [{ urls: "turn:turn.example", username: "u", credential: "c" }];
    trysteroJoiner({ ...BASE, turn })("K7QX");
    expect(configPassed()).toMatchObject({ turnConfig: turn });
  });
});
