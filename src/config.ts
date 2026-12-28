import { parse } from "smol-toml";
import configText from "../config.toml?raw";
import type { GraphicsSettings } from "./render/quality";
import type { CatSettings, Settings } from "./sim/types";

export interface CameraSettings {
  readonly height: number;
  readonly distance: number;
  readonly followLerp: number;
}

export interface NetSettings {
  readonly appId: string;
  /** Encrypts the matchmaking handshake; host and guest must match. */
  readonly roomPassword: string;
  /** Nostr relays for matchmaking; empty means Trystero's built-in list. */
  readonly relayUrls: readonly string[];
  readonly roomCodeLength: number;
  readonly snapshotsPerSecond: number;
  readonly inputsPerSecond: number;
  readonly stunServers: readonly string[];
  readonly networkCheckSeconds: number;
  readonly slowJoinSeconds: number;
  readonly interpolationDelaySeconds: number;
  readonly predictionDeadZoneMetres: number;
  readonly predictionSnapMetres: number;
  readonly predictionBlendPerSecond: number;
}

export interface AppSettings {
  readonly sim: Settings;
  readonly camera: CameraSettings;
  readonly graphics: GraphicsSettings;
  readonly net: NetSettings;
}

type Table = Record<string, unknown>;

function isTable(value: unknown): value is Table {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function table(parent: Table, key: string): Table {
  const value = parent[key];
  if (!isTable(value)) {
    throw new Error(`config.toml: [${key}] is missing`);
  }
  return value;
}

function num(parent: Table, key: string): number {
  const value = parent[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`config.toml: ${key} must be a number`);
  }
  return value;
}

function text(parent: Table, key: string): string {
  const value = parent[key];
  if (typeof value !== "string" || value === "") {
    throw new Error(`config.toml: ${key} must be a non-empty string`);
  }
  return value;
}

function textList(parent: Table, key: string): string[] {
  const value = parent[key];
  const items: readonly unknown[] = Array.isArray(value) ? value : [];
  const strings = items.filter((item): item is string => typeof item === "string" && item !== "");
  if (!Array.isArray(value) || strings.length !== items.length) {
    throw new Error(`config.toml: ${key} must be a list of non-empty strings`);
  }
  return strings;
}

const QUALITIES: readonly GraphicsSettings["quality"][] = ["auto", "high", "low"];

function graphicsSettings(root: Table): GraphicsSettings {
  const graphics = table(root, "graphics");
  const wanted = text(graphics, "quality");
  const quality = QUALITIES.find((name) => name === wanted);
  if (quality === undefined) {
    throw new Error(`config.toml: quality must be one of ${QUALITIES.join(", ")}`);
  }
  return {
    quality,
    minFps: num(graphics, "min_fps"),
    watchSeconds: num(graphics, "watch_seconds"),
    furShellsHigh: num(graphics, "fur_shells_high"),
    furShellsLow: num(graphics, "fur_shells_low"),
  };
}

/** Every relay must be a secure WebSocket address. An empty list is allowed. */
function relayList(parent: Table, key: string): string[] {
  const value = parent[key];
  if (Array.isArray(value) && value.length === 0) {
    return [];
  }
  const urls = textList(parent, key);
  const bad = urls.find((url) => !/^wss:\/\/\S+$/.test(url));
  if (bad !== undefined) {
    throw new Error(`config.toml: ${key} must list wss:// addresses, got "${bad}"`);
  }
  return urls;
}

function netSettings(root: Table): NetSettings {
  const net = table(root, "net");
  return {
    appId: text(net, "app_id"),
    roomPassword: text(net, "room_password"),
    relayUrls: relayList(net, "relay_urls"),
    roomCodeLength: num(net, "room_code_length"),
    snapshotsPerSecond: num(net, "snapshots_per_second"),
    inputsPerSecond: num(net, "inputs_per_second"),
    stunServers: textList(net, "stun_servers"),
    networkCheckSeconds: num(net, "network_check_seconds"),
    slowJoinSeconds: num(net, "slow_join_seconds"),
    interpolationDelaySeconds: num(net, "interpolation_delay_seconds"),
    predictionDeadZoneMetres: num(net, "prediction_dead_zone_metres"),
    predictionSnapMetres: num(net, "prediction_snap_metres"),
    predictionBlendPerSecond: num(net, "prediction_blend_per_second"),
  };
}

function catSettings(cats: Table, key: string): CatSettings {
  const cat = table(cats, key);
  return {
    speed: num(cat, "speed"),
    scale: num(cat, "scale"),
    captureMultiplier: num(cat, "capture_multiplier"),
    radius: num(cat, "radius"),
    computerNapSeconds: num(cat, "computer_nap_seconds"),
  };
}

function simSettings(root: Table): Settings {
  const capture = table(root, "capture");
  const cats = table(root, "cats");
  const zoom = table(root, "zoom");
  const swat = table(root, "swat");
  const hide = table(root, "hide");
  const stealth = table(root, "stealth");
  const treats = table(root, "treats");
  const mischief = table(root, "mischief");
  const bird = table(root, "bird");
  return {
    round: { durationSeconds: num(table(root, "round"), "duration_seconds") },
    capture: {
      secondsToCapture: num(capture, "seconds_to_capture"),
      pointsPerSecond: num(capture, "points_per_second"),
      radius: num(capture, "radius"),
      claimSeconds: num(capture, "claim_seconds"),
    },
    cats: { brother: catSettings(cats, "brother"), sister: catSettings(cats, "sister") },
    zoom: { windupSeconds: num(zoom, "windup_seconds"), boost: num(zoom, "boost") },
    swat: {
      range: num(swat, "range"),
      stunSeconds: num(swat, "stun_seconds"),
      cooldownSeconds: num(swat, "cooldown_seconds"),
      missCooldownSeconds: num(swat, "miss_cooldown_seconds"),
      fleeSeconds: num(swat, "flee_seconds"),
    },
    stealth: {
      seconds: num(stealth, "seconds"),
      cooldownSeconds: num(stealth, "cooldown_seconds"),
    },
    hide: { pointsPerSecond: num(hide, "points_per_second"), teaseRange: num(hide, "tease_range") },
    treats: {
      points: num(treats, "points"),
      respawnSeconds: num(treats, "respawn_seconds"),
      pickupRadius: num(treats, "pickup_radius"),
    },
    mischief: {
      points: num(mischief, "points"),
      knockRadius: num(mischief, "knock_radius"),
      knockPoints: num(mischief, "knock_points"),
      resetSeconds: num(mischief, "reset_seconds"),
    },
    bird: {
      seconds: num(bird, "seconds"),
      speed: num(bird, "speed"),
      scareRadius: num(bird, "scare_radius"),
      cooldownSeconds: num(bird, "cooldown_seconds"),
    },
  };
}

function parseSettings(text: string): AppSettings {
  const root: unknown = parse(text);
  if (!isTable(root)) {
    throw new Error("config.toml: not a table");
  }
  const camera = table(root, "camera");
  return {
    sim: simSettings(root),
    camera: {
      height: num(camera, "height"),
      distance: num(camera, "distance"),
      followLerp: num(camera, "follow_lerp"),
    },
    graphics: graphicsSettings(root),
    net: netSettings(root),
  };
}

export function loadSettings(): AppSettings {
  return parseSettings(configText);
}
