import { SoundBoard } from "./audio";
import { loadSettings, type AppSettings } from "./config";
import { MEOWS, feedbackFor } from "./feedback";
import { MAIN_FLOOR } from "./house/mainFloor";
import { platformHeightAt, toWorld } from "./house/toWorld";
import type { HouseFloor } from "./house/types";
import { Keyboard } from "./input/keyboard";
import { PlayerControl } from "./input/playerControl";
import { AbilityButton, TapInput } from "./input/pointer";
import { pickGoal } from "./input/tapGoal";
import { loadCatViews, type CatView } from "./render/catView";
import { FollowCamera } from "./render/followCamera";
import { sightLine } from "./render/groundPicker";
import { BirdView } from "./render/birdView";
import { buildHouse, type House } from "./render/houseView";
import { KnockableViews } from "./render/knockableViews";
import { Markers } from "./render/markers";
import { createStage, type Stage } from "./render/stage";
import {
  iceServers,
  lagFromUrl,
  roomFromUrl,
  trysteroJoiner,
  withLag,
  type JoinRoom,
  type LagOptions,
} from "./net";
import { Lobby } from "./netplay/lobby";
import { Online, type GameHooks, type OnlineRound } from "./netplay/online";
import { Troubleshooter, stunServers } from "./netplay/troubleshooter";
import { LocalMatch, computerRival, type Match } from "./play/localMatch";
import { buildNavs, createGame, otherCat, type NavGrid } from "./sim";
import {
  CAT_IDS,
  type CatId,
  type CatInput,
  type GameEvent,
  type GameState,
  type Settings,
  type Vec2,
  type WorldDef,
} from "./sim/types";
import { abilityStatus } from "./ui/ability";
import { element } from "./ui/dom";
import { Hud } from "./ui/hud";
import { menuFailed, menuReady } from "./ui/loading";
import { MischiefList } from "./ui/mischiefList";
import { Screens, catName, type RoundMode } from "./ui/screens";
import { sceneFor, type SceneName } from "./victory/script";
import { VictoryShow } from "./victory/show";

const MAX_FRAME = 0.1;
const MS_PER_SECOND = 1000;
const HALF = 0.5;

function hintFor(cat: CatId, settings: Settings): string {
  const ability =
    cat === "brother"
      ? `Space swats ${catName("sister")}.`
      : `Space: unseen for ${String(settings.stealth.seconds)} seconds.`;
  return `Click or use WASD to move. Sit still on a ring to claim it. ${ability}`;
}

interface Controls {
  readonly keyboard: Keyboard;
  readonly ability: AbilityButton;
}

/** Owns one running house: the rules state, the things drawn, and the loop that joins them. */
class Game implements GameHooks {
  /** The board shown behind the menus, before a round starts. */
  private readonly idle: GameState;
  private match: Match | null = null;
  /** Set for a round played with a friend; null when playing the computer. */
  private online: OnlineRound | null = null;
  /** The round ended and the result is showing; a guest leaves this when the host starts again. */
  private roundOver = false;
  private player: CatId | null = null;
  private lastTime = 0;
  private openFriend: () => void = () => undefined;
  private readonly followCamera: FollowCamera;
  private readonly hud = new Hud();
  private readonly mischiefList = new MischiefList();
  private readonly sounds = new SoundBoard();
  private readonly screens: Screens;
  private readonly center: Vec2;
  private readonly control: PlayerControl;

  constructor(
    private readonly settings: AppSettings,
    private readonly floor: HouseFloor,
    private readonly world: WorldDef,
    private readonly navs: Readonly<Record<CatId, NavGrid>>,
    private readonly stage: Stage,
    private readonly house: House,
    private readonly cats: Record<CatId, CatView>,
    private readonly markers: Markers,
    private readonly knockables: KnockableViews,
    private readonly bird: BirdView,
    private readonly victory: VictoryShow,
    controls: Controls,
  ) {
    this.idle = createGame(world, settings.sim);
    this.followCamera = new FollowCamera(stage.camera, settings.camera, world.bounds);
    this.center = {
      x: (world.bounds.minX + world.bounds.maxX) * HALF,
      z: (world.bounds.minZ + world.bounds.maxZ) * HALF,
    };
    this.control = new PlayerControl(controls.keyboard, controls.ability, navs, (target) => {
      const height = target === null ? 0 : platformHeightAt(floor, target.x, target.z);
      markers.setGoal(target, height);
    });
    this.screens = new Screens({
      onPick: (cat) => {
        this.beginSolo(cat);
      },
      onAgain: () => {
        this.playAgain();
      },
      onLeave: () => {
        this.leaveRoom();
      },
      onFriend: () => {
        this.openFriend();
      },
    });
  }

  /** How the menu's "Play with a friend" button opens the lobby. */
  setFriendEntry(open: () => void): void {
    this.openFriend = open;
  }

  /** Browsers only start sound from a tap or click, and an online round starts from the network. */
  unlockSound(): void {
    this.sounds.unlock();
  }

  /** Opens straight onto a screen other than the cat picker, such as the lobby from an invite link. */
  hideMenu(): void {
    this.screens.hideSelect();
  }

  // --- GameHooks: what an online session can ask of the game -------------------------------

  startRound(cat: CatId, match: Match, online: OnlineRound): void {
    this.screens.hideResult();
    this.begin(cat, match, online);
  }

  say(text: string): void {
    this.hud.say(text);
  }

  showNotice(title: string, detail: string): void {
    this.reset();
    this.screens.showNotice(title, detail);
  }

  idleState(): GameState {
    return this.idle;
  }

  backToMenu(): void {
    this.reset();
    this.screens.showSelect();
  }

  // -----------------------------------------------------------------------------------------

  private get state(): GameState {
    return this.match?.state ?? this.idle;
  }

  /** Read-only peek for play-testing from the browser console. */
  snapshot(): { readonly player: CatId | null; readonly state: GameState } {
    return { player: this.player, state: this.state };
  }

  private get mode(): RoundMode {
    if (this.online === null) {
      return "solo";
    }
    return this.online.canRestart ? "host" : "guest";
  }

  private beginSolo(cat: CatId): void {
    const sim = this.settings.sim;
    const rival = computerRival(this.world, sim, this.navs, otherCat(cat));
    this.begin(cat, new LocalMatch(this.world, sim, cat, rival), null);
  }

  private playAgain(): void {
    if (this.online?.canRestart === true) {
      this.online.restart();
      return;
    }
    this.backToMenu();
  }

  private leaveRoom(): void {
    const online = this.online;
    if (online === null) {
      this.backToMenu();
      return;
    }
    online.leave();
  }

  private begin(cat: CatId, match: Match, online: OnlineRound | null): void {
    this.match = match;
    this.online = online;
    this.player = cat;
    this.roundOver = false;
    this.victory.end();
    this.showRoundUi(cat);
  }

  private showRoundUi(cat: CatId): void {
    this.hud.show(cat, this.world.napPoints.length, hintFor(cat, this.settings.sim));
    this.mischiefList.show(cat, this.world.mischief);
    this.sounds.unlock();
    this.sounds.play(MEOWS[cat]);
    this.control.begin(cat);
  }

  private reset(): void {
    this.player = null;
    this.match = null;
    this.online = null;
    this.roundOver = false;
    this.victory.end();
    this.hud.hide();
    this.mischiefList.hide();
    this.sounds.setPurring(false);
    this.control.end();
  }

  /** The player tapped or clicked the stage: walk there. */
  tap(clientX: number, clientY: number): void {
    if (this.player === null || this.state.phase !== "playing") {
      return;
    }
    const line = sightLine(this.stage.camera, this.stage.renderer.domElement, clientX, clientY);
    const spot = pickGoal(line, this.floor.napPoints);
    if (spot === null) {
      return;
    }
    this.control.walkTo(this.state.cats[this.player], spot);
  }

  private wireMute(): void {
    const button = element("mute", HTMLButtonElement);
    button.addEventListener("click", () => {
      const muted = !this.sounds.muted;
      this.sounds.unlock();
      this.sounds.setMuted(muted);
      button.textContent = muted ? "Sound off" : "Sound on";
      button.setAttribute("aria-pressed", String(muted));
    });
  }

  /** Starts the loop. Settles once the slow first draw is done, so picking a cat responds at once. */
  start(): Promise<void> {
    this.wireMute();
    new ResizeObserver(() => {
      this.stage.resize();
    }).observe(this.stage.renderer.domElement);
    return new Promise((resolve) => {
      requestAnimationFrame((time) => {
        this.lastTime = time;
        this.stage.warmUp();
        this.frame(time);
        resolve();
      });
    });
  }

  private frame(time: number): void {
    const dt = Math.min((time - this.lastTime) / MS_PER_SECOND, MAX_FRAME);
    this.lastTime = time;
    this.advance(dt);
    this.draw(dt);
    requestAnimationFrame((next) => {
      this.frame(next);
    });
  }

  private advance(dt: number): void {
    const player = this.player;
    if (player === null || this.match === null) {
      return;
    }
    this.reactAll(
      this.match.advance(dt, () => this.control.input(this.state.cats[player])),
      player,
    );
    this.resumeIfRestarted(player);
  }

  /** A guest learns of a new round only from the snapshots: the phase goes back to playing. */
  private resumeIfRestarted(player: CatId): void {
    if (!this.roundOver || this.state.phase !== "playing") {
      return;
    }
    this.roundOver = false;
    this.victory.end();
    this.screens.hideResult();
    this.showRoundUi(player);
  }

  /** Play-testing aid: runs the rules ahead with a fixed input instead of waiting for real time. */
  fastForward(seconds: number, input: CatInput): void {
    const player = this.player;
    if (player === null || !(this.match instanceof LocalMatch)) {
      return;
    }
    this.reactAll(this.match.fastForward(seconds, input), player);
  }

  private reactAll(events: readonly GameEvent[], player: CatId): void {
    events.forEach((event) => {
      this.react(event, player);
    });
  }

  private react(event: GameEvent, player: CatId): void {
    const feedback = feedbackFor(event, player, this.world);
    if (feedback.toast !== null) {
      this.hud.say(feedback.toast);
    }
    feedback.sounds.forEach((sound) => {
      this.sounds.play(sound);
    });
    if (event.kind === "swatted" || event.kind === "swat_missed") {
      this.cats.brother.playSwat();
    }
    if (event.kind === "round_over") {
      this.roundOver = true;
      this.hud.hide();
      this.mischiefList.hide();
      this.control.end();
      this.screens.showResult(this.state, player, event.winner, this.mode);
      if (event.winner !== "tie") {
        this.victory.begin(sceneFor(this.state, event.winner));
      }
    }
  }

  /** Play-testing aid: shows one of the winners' scenes without playing a round. */
  playVictory(name: SceneName): void {
    this.screens.hideSelect();
    this.victory.begin(name);
  }

  private draw(dt: number): void {
    this.house.update(dt);
    if (this.victory.playing) {
      this.drawVictory(dt);
    } else {
      this.drawRound(dt);
    }
    this.stage.render(dt);
  }

  private drawVictory(dt: number): void {
    const moment = this.victory.update(dt);
    moment?.sounds.forEach((sound) => {
      this.sounds.play(sound);
    });
    this.sounds.setPurring(moment?.purring === true);
  }

  private drawRound(dt: number): void {
    const groundAt = (x: number, z: number): number => platformHeightAt(this.floor, x, z);
    for (const id of CAT_IDS) {
      this.cats[id].update(this.state.cats[id], groundAt, dt, this.player === "sister");
    }
    this.markers.update(this.state, dt);
    this.knockables.update(this.state, dt);
    this.bird.update(this.state.bird, dt);
    this.hud.update(this.state);
    this.mischiefList.update(this.state);
    if (this.player !== null) {
      this.hud.showAbility(abilityStatus(this.state.cats[this.player]));
    }
    const me = this.player === null ? null : this.state.cats[this.player];
    this.sounds.setPurring(me !== null && me.napping && this.state.phase === "playing");
    const focus = this.player === null ? this.center : this.state.cats[this.player].pos;
    this.followCamera.update(focus, dt);
  }
}

/** Testing aid, on with `?lag=200`: docs/multiplayer.md#testing-with-lag-on-one-computer */
function lagged(joiner: JoinRoom, lag: LagOptions | null): JoinRoom {
  if (lag === null) {
    return joiner;
  }
  console.info(
    `net: simulating ${String(lag.latencyMs)} ms lag, ${String(lag.jitterMs)} ms jitter`,
  );
  return (code) => withLag(joiner(code), lag);
}

/** Leaving tells the friend and the relays at once; a page restored from the back-forward cache starts afresh. */
function leaveWithThePage(session: Online): void {
  window.addEventListener("pagehide", () => {
    session.leave();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      window.location.reload();
    }
  });
}

/** Hooks up "Play with a friend": the lobby, rooms over Trystero, and invite links. */
function wireOnline(
  game: Game,
  settings: AppSettings,
  online: ConstructorParameters<typeof Online>[1],
): void {
  const net = settings.net;
  const lobby: Lobby = new Lobby(
    {
      onHost: (cat) => {
        game.unlockSound();
        session.host(cat);
      },
      onJoin: (code) => {
        game.unlockSound();
        session.join(code);
      },
      onBack: () => {
        session.leave();
        lobby.hide();
        game.backToMenu();
      },
      onCheckNetwork: () => {
        help.runCheck();
      },
      report: () => help.report(),
    },
    net.roomCodeLength,
  );
  const transport = {
    appId: net.appId,
    password: net.roomPassword,
    relayUrls: net.relayUrls,
    stun: stunServers(net),
  };
  // The network check tests every server the game uses, including TURN if one is added.
  const help = new Troubleshooter(lobby, net, iceServers(transport));
  const lag = lagFromUrl(window.location.href);
  const joiners = {
    host: lagged(trysteroJoiner({ ...transport, passive: true }), lag),
    guest: lagged(trysteroJoiner({ ...transport, passive: false }), lag),
  };
  const session = new Online(net, online, joiners, lobby, game, help);
  leaveWithThePage(session);
  game.setFriendEntry(() => {
    lobby.open();
  });
  const invited = roomFromUrl(window.location.href, net.roomCodeLength);
  if (invited !== null) {
    // Drop the code from the address bar so a reload later does not reopen a room that has closed.
    window.history.replaceState(null, "", window.location.pathname);
    game.hideMenu();
    lobby.open(invited);
  }
}

async function boot(): Promise<Game> {
  const settings = loadSettings();
  const floor = MAIN_FLOOR;
  const world = toWorld(floor);
  const stage = createStage(element("stage", HTMLCanvasElement), world.bounds, settings.graphics);
  const [house, cats, markers, knockables] = await Promise.all([
    buildHouse(floor),
    loadCatViews(settings.sim.cats),
    Markers.load(floor.napPoints, floor.treatSpawns, settings.sim.capture.claimSeconds),
    KnockableViews.load(floor.knockables),
  ]);
  const { furShellsHigh, furShellsLow } = settings.graphics;
  stage.onQuality((quality) => {
    const shells = quality === "high" ? furShellsHigh : furShellsLow;
    CAT_IDS.forEach((id) => {
      cats[id].setFurShells(shells);
    });
  });
  const bird = new BirdView(floor.bird);
  const victory = await VictoryShow.load(cats, stage, [markers.object, bird.object]);
  stage.scene.add(
    house.object,
    markers.object,
    knockables.object,
    bird.object,
    victory.object,
    cats.brother.object,
    cats.sister.object,
  );

  const navs = buildNavs(world, settings.sim);
  const game = new Game(
    settings,
    floor,
    world,
    navs,
    stage,
    house,
    cats,
    markers,
    knockables,
    bird,
    victory,
    {
      keyboard: new Keyboard(window),
      ability: new AbilityButton(element("swat-button", HTMLElement)),
    },
  );
  wireOnline(game, settings, { world, sim: settings.sim, navs });
  new TapInput(stage.renderer.domElement, (x, y) => {
    game.tap(x, y);
  });
  await game.start();
  return game;
}

declare global {
  interface Window {
    catsGame?: Game;
  }
}

void boot().then(
  (game) => {
    window.catsGame = game;
    menuReady();
  },
  (error: unknown) => {
    menuFailed();
    throw error;
  },
);
