import { describe, expect, it, vi } from "vitest";
import { loadSettings } from "../config";
import { MAIN_FLOOR } from "../house/mainFloor";
import { toWorld } from "../house/toWorld";
import { MemoryHub, settle } from "../net";
import { buildNavs, createGame } from "../sim";
import { Online, type GameHooks, type LobbyScreen, type RoomHelp } from "./online";
import { PROTOCOL_VERSION } from "./protocol";

const { sim, net } = loadSettings();
const world = toWorld(MAIN_FLOOR);
const CONTROL = "ctl";
const HOST_ID = "host";

function fakes() {
  const hooks = {
    startRound: vi.fn<GameHooks["startRound"]>(),
    say: vi.fn<GameHooks["say"]>(),
    showNotice: vi.fn<GameHooks["showNotice"]>(),
    idleState: () => createGame(world, sim),
    backToMenu: vi.fn<GameHooks["backToMenu"]>(),
  };
  const lobby = {
    showRoom: vi.fn<LobbyScreen["showRoom"]>(),
    say: vi.fn<LobbyScreen["say"]>(),
    hide: vi.fn<LobbyScreen["hide"]>(),
  };
  const help: RoomHelp = { follow: vi.fn<RoomHelp["follow"]>(), stop: vi.fn<RoomHelp["stop"]>() };
  return { hooks, lobby, help };
}

/** Joins as a guest a room whose host, played by hand here, sends `controls` in turn. */
async function joinHostSaying(controls: readonly unknown[]) {
  const hub = new MemoryHub();
  const hostRoom = hub.join(HOST_ID);
  hostRoom.onPeerJoin((peer) => {
    for (const control of controls) hostRoom.channel(CONTROL).send(control, peer);
  });
  const { hooks, lobby, help } = fakes();
  const navs = buildNavs(world, sim);
  const joiners = { host: () => hub.join("host"), guest: () => hub.join("guest") };
  const online = new Online(net, { world, sim, navs }, joiners, lobby, hooks, help);
  online.join("K7QX");
  await settle();
  return { hooks, lobby };
}

const HELLO = { kind: "hello", protocol: PROTOCOL_VERSION, welcome: { cat: "brother" } };
const FULL = { kind: "full" };

describe("joining a room", () => {
  it("welcome_starts_the_round", async () => {
    const { hooks } = await joinHostSaying([HELLO]);
    expect(hooks.startRound).toHaveBeenCalledOnce();
    expect(hooks.showNotice).not.toHaveBeenCalled();
  });

  it("full_room_is_said_in_the_lobby", async () => {
    const { hooks, lobby } = await joinHostSaying([FULL]);
    expect(hooks.startRound).not.toHaveBeenCalled();
    expect(lobby.say).toHaveBeenLastCalledWith("That room already has two players.");
  });

  it("seat_lost_to_another_guest_ends_the_round_with_a_notice", async () => {
    const { hooks } = await joinHostSaying([HELLO, FULL]);
    expect(hooks.showNotice).toHaveBeenCalledWith(
      "Room full",
      "That room already has two players.",
    );
  });
});
