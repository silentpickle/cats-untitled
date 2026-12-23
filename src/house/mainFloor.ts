import type { Vec2 } from "../sim/types";
import type {
  FurnitureDef,
  HouseFloor,
  Size3,
  SurfaceName,
  Turns,
  WallDef,
  WallKind,
} from "./types";

/**
 * Main floor, laid out from the floor plan of the twin house (docs/plan.md) and dressed from
 * photos of the real one. Metres; x runs east, z runs south toward the camera. The fireplace
 * wall is north so the camera faces it.
 *
 * Rough map:      patio      north (balcony slider, fireplace)
 *   den (dining table) |  living room      |  primary bedroom (juts out north)
 *   kitchen + island   |                   |  hall, closet, bath
 *   laundry | stairs   |  foyer            |  bath
 *   (garage, not built)   front door       |  second bedroom
 *
 * Walls inside the house are low curbs so the camera sees over them; only the pillar wall behind
 * the island stands full height.
 */

const FACES_SOUTH: Turns = 0;
const FACES_WEST: Turns = 1;
const FACES_NORTH: Turns = 2;
const FACES_EAST: Turns = 3;
const HALF = 0.5;

/** Colours picked off the photos of the house. */
const COLORS = {
  halfWall: 0x5d667a,
  trim: 0xf7f5f0,
  patioRail: 0x7a2f22,
} as const;

function wall(x1: number, z1: number, x2: number, z2: number, kind: WallKind = "wall"): WallDef {
  return { from: { x: x1, z: z1 }, to: { x: x2, z: z2 }, kind };
}

function curb(x1: number, z1: number, x2: number, z2: number, kind: WallKind = "wall"): WallDef {
  return { ...wall(x1, z1, x2, z2, kind), cutaway: true };
}

const OUTSIDE_WALLS: readonly WallDef[] = [
  // North: the sliding door off the den, its east panel slid open onto the patio, a window either
  // side of the fireplace, then the primary bedroom, which juts out 0.7 m past the living room, with
  // its window.
  wall(0, 0, 0.6, 0),
  // Den slider width: see docs/DESIGN.md#house-layout-and-navigation.
  wall(0.6, 0, 2.6, 0, "catDoor"),
  wall(2.6, 0, 3.1, 0),
  wall(3.1, 0, 3.9, 0, "window"),
  wall(3.9, 0, 5.9, 0),
  wall(5.9, 0, 6.7, 0, "window"),
  wall(6.7, 0, 7, 0),
  wall(7, 0, 7, -0.7),
  wall(7, -0.7, 8.4, -0.7),
  wall(8.4, -0.7, 10.2, -0.7, "window"),
  wall(10.2, -0.7, 11.4, -0.7),
  wall(11.4, -0.7, 11.4, 12.1),
  // West: kitchen window over the sink.
  wall(0, 0, 0, 4.2),
  wall(0, 4.2, 0, 5.3, "window"),
  wall(0, 5.3, 0, 9.4),
  // South is cut away: the door to the garage from the laundry, then the front door.
  curb(0, 9.4, 1.2, 9.4),
  curb(1.2, 9.4, 2.1, 9.4, "door"),
  curb(2.1, 9.4, 6.3, 9.4),
  curb(6.3, 9.4, 7.3, 9.4, "door"),
  curb(7.3, 9.4, 7.95, 9.4),
  // The second bedroom sticks out past the front door.
  curb(7.95, 9.4, 7.95, 12.1),
  curb(7.95, 12.1, 11.4, 12.1),
];

/** The patio out the sliding door: red-stained boards, railed on three sides. */
const PATIO = { minX: 0.5, minZ: -1.8, maxX: 2.9, maxZ: 0 } as const;
const RAIL = {
  thick: 0.08,
  postSize: 0.1,
  postSpacing: 0.6,
  topLift: 0.78,
  topHeight: 0.07,
  midLift: 0.4,
  midHeight: 0.05,
} as const;

function railBar(id: string, from: Vec2, to: Vec2, lift: number, h: number): FurnitureDef {
  return {
    id,
    pos: { x: (from.x + to.x) * HALF, z: (from.z + to.z) * HALF },
    size: {
      w: Math.abs(to.x - from.x) + RAIL.thick,
      d: Math.abs(to.z - from.z) + RAIL.thick,
      h,
    },
    turns: FACES_SOUTH,
    lift,
    color: COLORS.patioRail,
  };
}

function railPosts(id: string, from: Vec2, to: Vec2): FurnitureDef[] {
  const span = Math.hypot(to.x - from.x, to.z - from.z);
  const gaps = Math.max(1, Math.round(span / RAIL.postSpacing));
  return Array.from({ length: gaps + 1 }, (_, i) => ({
    id: `${id}_post_${String(i)}`,
    pos: { x: from.x + ((to.x - from.x) * i) / gaps, z: from.z + ((to.z - from.z) * i) / gaps },
    size: { w: RAIL.postSize, d: RAIL.postSize, h: RAIL.topLift },
    turns: FACES_SOUTH,
    color: COLORS.patioRail,
  }));
}

/** One side of the railing. The top rail is what stops the cats; posts and the middle rail are looks. */
function patioRail(id: string, from: Vec2, to: Vec2): FurnitureDef[] {
  return [
    { ...railBar(`${id}_top`, from, to, RAIL.topLift, RAIL.topHeight), blocks: "both" },
    railBar(`${id}_mid`, from, to, RAIL.midLift, RAIL.midHeight),
    ...railPosts(id, from, to),
  ];
}

const PATIO_CORNERS = {
  houseWest: { x: PATIO.minX, z: PATIO.maxZ },
  farWest: { x: PATIO.minX, z: PATIO.minZ },
  farEast: { x: PATIO.maxX, z: PATIO.minZ },
  houseEast: { x: PATIO.maxX, z: PATIO.maxZ },
} as const;

const PATIO_RAILS: readonly FurnitureDef[] = [
  ...patioRail("rail_west", PATIO_CORNERS.houseWest, PATIO_CORNERS.farWest),
  ...patioRail("rail_north", PATIO_CORNERS.farWest, PATIO_CORNERS.farEast),
  ...patioRail("rail_east", PATIO_CORNERS.farEast, PATIO_CORNERS.houseEast),
];

const INSIDE_WALLS: readonly WallDef[] = [
  // Kitchen: the pillar wall behind the island, the walkthrough, then the fridge wall.
  wall(3.1, 3.4, 3.1, 4.5),
  curb(3.1, 5.7, 3.1, 9.4),
  // Kitchen to laundry, with the laundry door left open.
  curb(0, 7, 1.1, 7),
  curb(2.2, 7, 3.1, 7),
  // Bedroom-wing hall clearance: see docs/DESIGN.md#house-layout-and-navigation.
  curb(7, 0, 7, 4.4),
  curb(7, 5.5, 7, 6.3),
  // Primary bedroom's south wall: doors to the hall, the walk-in closet and its bath.
  curb(7, 3.1, 7.15, 3.1),
  curb(8.05, 3.1, 8.45, 3.1),
  curb(9.35, 3.1, 10.1, 3.1),
  curb(11, 3.1, 11.4, 3.1),
  curb(8.2, 3.1, 8.2, 6.3),
  curb(9.8, 3.1, 9.8, 6.3),
  curb(7, 6.3, 11.4, 6.3),
  // Second bath, off the foyer.
  curb(8.8, 6.3, 8.8, 7),
  curb(8.8, 7.9, 8.8, 8.3),
  curb(8.8, 8.3, 11.4, 8.3),
];

/** One drawn-back curtain beside a living-room window. */
function curtain(id: string, x: number): FurnitureDef {
  return {
    id,
    pos: { x, z: 0.14 },
    size: { w: 0.35, d: 0.08, h: 2.2 },
    turns: FACES_SOUTH,
    surface: "floralCurtain",
    pleated: true,
  };
}

/** A framed picture on the north wall. */
function picture(
  id: string,
  x: number,
  z: number,
  size: Size3,
  lift: number,
  surface: SurfaceName,
): FurnitureDef {
  return { id, pos: { x, z }, size, turns: FACES_SOUTH, lift, surface };
}

const NO_FOOTPRINT: Size3 = { w: 0, d: 0, h: 0 };

/** A model that is only for looking at: the rules never see it. */
function scenery(
  id: string,
  prop: string,
  x: number,
  z: number,
  turns: Turns,
  lift = 0,
): FurnitureDef {
  return { id, prop, pos: { x, z }, size: NO_FOOTPRINT, turns, lift };
}

/** What the photos add around the living room: throws, pillows, pictures, the rocker, a box. */
const LIVING_DRESSING: readonly FurnitureDef[] = [
  picture("painting_tree", 7.65, -0.6, { w: 0.95, d: 0.03, h: 0.63 }, 1.25, "treePainting"),
  picture("painting_cat", 2.75, 0.1, { w: 0.32, d: 0.03, h: 0.4 }, 1.25, "catPainting"),

  {
    id: "rocker",
    prop: "rocker",
    pos: { x: 5, z: 4.25 },
    size: { w: 0.55, d: 0.6, h: 0.95 },
    turns: FACES_NORTH,
    lift: 0.04,
    platformHeight: 0.45,
  },
  {
    id: "console_bench",
    prop: "console",
    pos: { x: 3.55, z: 1.5 },
    size: { w: 0.38, d: 1.05, h: 0.62 },
    turns: FACES_EAST,
    platformHeight: 0.65,
  },
  {
    id: "cardboard_box",
    prop: "cardboard_box",
    pos: { x: 6.2, z: 0.55 },
    size: { w: 0.45, d: 0.4, h: 0.3 },
    turns: FACES_SOUTH,
  },
  ...["stool_west", "stool_east"].map((id, i): FurnitureDef => ({
    id,
    prop: "bar_stool",
    pos: { x: i === 0 ? 1.55 : 2.95, z: 3.17 },
    size: { w: 0.36, d: 0.36, h: 0.75 },
    turns: FACES_NORTH,
  })),
];

const LIVING: readonly FurnitureDef[] = [
  scenery("mantel_decor", "mantel_decor", 4.85, 0.36, FACES_SOUTH, 1.25),
  scenery("wall_sun", "wall_sun", 3.2, 3.95, FACES_EAST, 1.55),
  curtain("curtain_a", 3.05),
  curtain("curtain_b", 3.9),
  curtain("curtain_c", 5.85),
  curtain("curtain_d", 6.75),
  {
    id: "fireplace",
    prop: "fireplace",
    pos: { x: 4.85, z: 0.3 },
    size: { w: 1.5, d: 0.45, h: 1.25 },
    turns: FACES_SOUTH,
    blocks: "both",
  },
  {
    id: "tv",
    prop: "tv",
    pos: { x: 4.85, z: 0.22 },
    size: { w: 1.4, d: 0.1, h: 0.8 },
    turns: FACES_SOUTH,
    lift: 1.4,
  },
  {
    id: "plant",
    prop: "house_plant",
    pos: { x: 3.5, z: 0.45 },
    size: { w: 0.5, d: 0.5, h: 1.1 },
    turns: FACES_SOUTH,
    blocks: "both",
  },
  // One sectional along the bedroom-wing wall with a short return at its south end; the rocker
  // (LIVING_DRESSING) sits past that, leaving the floor between them and the kitchen bar open.
  {
    id: "sofa_east",
    prop: "sofa_long",
    pos: { x: 6.5, z: 2.4 },
    size: { w: 0.95, d: 2.2, h: 0.85 },
    turns: FACES_WEST,
    platformHeight: 0.42,
  },
  {
    id: "sofa_return",
    prop: "sofa_short",
    pos: { x: 6.22, z: 3.95 },
    size: { w: 1.5, d: 0.9, h: 0.85 },
    turns: FACES_NORTH,
    platformHeight: 0.42,
  },
  {
    id: "rug_living",
    pos: { x: 5.3, z: 2.45 },
    size: { w: 2.4, d: 2, h: 0.02 },
    turns: FACES_SOUTH,
    surface: "vintageRug",
  },
  {
    id: "coffee_table",
    prop: "coffee_table",
    pos: { x: 5.35, z: 2.4 },
    size: { w: 1.2, d: 0.7, h: 0.45 },
    turns: FACES_SOUTH,
    blocks: "brother",
    hide: true,
  },
  {
    id: "side_table",
    prop: "side_table",
    pos: { x: 6.6, z: 1 },
    size: { w: 0.45, d: 0.45, h: 0.5 },
    turns: FACES_WEST,
    blocks: "both",
  },
  {
    id: "floor_lamp",
    prop: "floor_lamp",
    pos: { x: 6.7, z: 0.4 },
    size: { w: 0.35, d: 0.35, h: 1.5 },
    turns: FACES_SOUTH,
    blocks: "both",
  },
  {
    id: "floor_cushions",
    prop: "floor_cushion",
    pos: { x: 3.8, z: 5.9 },
    size: { w: 0.6, d: 0.6, h: 0.22 },
    turns: FACES_SOUTH,
    platformHeight: 0.22,
  },
  {
    id: "hall_cabinet",
    prop: "hall_cabinet",
    pos: { x: 6.7, z: 5.9 },
    size: { w: 0.45, d: 0.6, h: 0.8 },
    turns: FACES_WEST,
    blocks: "both",
  },
  ...LIVING_DRESSING,
];

function chair(id: string, x: number, z: number, turns: Turns): FurnitureDef {
  return {
    id,
    prop: "dining_chair",
    pos: { x, z },
    size: { w: 0.42, d: 0.42, h: 0.9 },
    turns,
    blocks: "both",
  };
}

/** One perch of the cat tree, for the rules; the tree itself is one model. */
function perch(id: string, x: number, z: number, side: number, top: number): FurnitureDef {
  return {
    id,
    unseen: true,
    pos: { x, z },
    size: { w: side, d: side, h: top },
    turns: FACES_SOUTH,
    platformHeight: top,
  };
}

const CAT_TREE: readonly FurnitureDef[] = [
  scenery("cat_tree", "cat_tree", 2.72, 0.58, FACES_SOUTH),
  perch("cat_tree_perch_low", 2.56, 0.72, 0.36, 0.44),
  perch("cat_tree_perch_high", 2.86, 0.44, 0.38, 0.8),
];

/** The slider's vertical blinds, drawn back over the panel that stays shut. */
const BLINDS: FurnitureDef = {
  id: "slider_blinds",
  pos: { x: 0.9, z: 0.14 },
  size: { w: 0.6, d: 0.1, h: 2.1 },
  turns: FACES_SOUTH,
  color: COLORS.trim,
  pleated: true,
};

const DEN: readonly FurnitureDef[] = [
  BLINDS,
  ...CAT_TREE,
  {
    id: "rug_dining",
    pos: { x: 1.6, z: 2 },
    size: { w: 2.6, d: 2.4, h: 0.02 },
    turns: FACES_SOUTH,
    surface: "diamondRug",
    round: true,
  },
  {
    id: "dining_table",
    prop: "dining_table",
    pos: { x: 1.6, z: 2 },
    size: { w: 1.5, d: 0.9, h: 0.75 },
    turns: FACES_SOUTH,
    blocks: "brother",
    hide: true,
  },
  chair("chair_nw", 1.1, 1.25, FACES_SOUTH),
  chair("chair_ne", 2.1, 1.25, FACES_SOUTH),
  chair("chair_sw", 1.1, 2.75, FACES_NORTH),
  chair("chair_se", 2.1, 2.75, FACES_NORTH),
];

/**
 * The island: a counter on the kitchen side backed by a taller half wall on the den side, which
 * turns the corner into the full-height pillar wall (INSIDE_WALLS) with more counter in front.
 */
const ISLAND: readonly FurnitureDef[] = [
  scenery("island", "island", 2.3, 3.98, FACES_SOUTH),
  {
    id: "island_bar",
    unseen: true,
    pos: { x: 2.3, z: 3.5 },
    size: { w: 1.6, d: 0.2, h: 1.1 },
    turns: FACES_SOUTH,
    platformHeight: 1.15,
  },
  {
    id: "island_counter",
    unseen: true,
    pos: { x: 2.3, z: 3.85 },
    size: { w: 1.6, d: 0.5, h: 0.9 },
    turns: FACES_SOUTH,
    platformHeight: 0.95,
  },
  {
    id: "island_return",
    unseen: true,
    pos: { x: 2.76, z: 4.35 },
    size: { w: 0.52, d: 0.5, h: 0.9 },
    turns: FACES_SOUTH,
    blocks: "both",
  },
  {
    id: "pet_bed",
    prop: "pet_bed",
    pos: { x: 2.4, z: 3.87 },
    size: { w: 0.5, d: 0.38, h: 0.1 },
    turns: FACES_SOUTH,
    lift: 0.95,
  },
];

function counter(id: string, prop: string, x: number, z: number, turns: Turns): FurnitureDef {
  const alongWall = 0.75;
  const deep = 0.6;
  const facesSideways = turns === FACES_EAST || turns === FACES_WEST;
  return {
    id,
    prop,
    pos: { x, z },
    size: { w: facesSideways ? deep : alongWall, d: facesSideways ? alongWall : deep, h: 0.95 },
    turns,
    blocks: "both",
  };
}

const KITCHEN: readonly FurnitureDef[] = [
  ...ISLAND,
  counter("counter_west_a", "cabinet_doors", 0.38, 3.98, FACES_EAST),
  counter("sink", "sink", 0.38, 4.73, FACES_EAST),
  counter("counter_west_b", "cabinet_drawers", 0.38, 5.48, FACES_EAST),
  counter("stove", "stove", 0.38, 6.23, FACES_EAST),
  counter("counter_fridge", "cabinet_doors", 2.72, 6.02, FACES_WEST),
  {
    id: "fridge",
    prop: "fridge",
    pos: { x: 2.66, z: 6.58 },
    size: { w: 0.72, d: 0.7, h: 1.8 },
    turns: FACES_WEST,
    blocks: "both",
  },
  {
    id: "food_bowl",
    prop: "food_bowls",
    pos: { x: 1.6, z: 6.75 },
    size: { w: 0.3, d: 0.2, h: 0.08 },
    turns: FACES_SOUTH,
  },
];

/** Washer or dryer: cats can sit on top, where it is warm. */
function machine(id: string, prop: string, z: number): FurnitureDef {
  return {
    id,
    prop,
    pos: { x: 0.45, z },
    size: { w: 0.7, d: 0.68, h: 0.95 },
    turns: FACES_EAST,
    platformHeight: 0.95,
  };
}

const LAUNDRY: readonly FurnitureDef[] = [
  machine("washer", "washer", 7.6),
  machine("dryer", "dryer", 8.35),
  {
    id: "pantry",
    prop: "pantry",
    pos: { x: 2.78, z: 8.1 },
    size: { w: 0.45, d: 1.5, h: 1.7 },
    turns: FACES_WEST,
    blocks: "both",
  },
];

/**
 * The stairs down to the basement, which is not built yet, so they are scenery: an L that starts at
 * the top step beside the kitchen doorway, runs south along the kitchen wall to a landing in the
 * corner, then turns east toward the coat closet. Each step is drawn a shade darker so the well
 * reads as going down. Cats can look in from the top but not walk down.
 */
const STAIRS = {
  west: 3.1,
  top: 6.5,
  /** Inside face of the half wall along the upper flight; the landing is as wide. */
  flightEast: 4.1,
  landingNorth: 8.2,
  south: 9.4,
  /** Coat closet's west wall, where the lower flight ends. */
  east: 5.1,
  upperSteps: 7,
  lowerSteps: 4,
  /** Steps from the main floor to the basement floor; the shading reaches dark at the bottom. */
  totalSteps: 13,
  treadHeight: 0.02,
} as const;

const HALF_WALL = { height: 0.95, thick: 0.12, capHeight: 0.04, capOverhang: 0.04 } as const;
const TOP_SHADE = 0.75;
/** The carpet colour the renderer uses, which the stairs are covered in too. */
const FLOOR_CARPET = 0xd9cfbd;
const BYTE = 0xff;
const RED_SHIFT = 16;
const GREEN_SHIFT = 8;

/** Carpet colour darkened for the `step`th step down. */
function stepColor(step: number): number {
  const light = TOP_SHADE * (1 - step / STAIRS.totalSteps);
  const scale = (shift: number): number => Math.round(((FLOOR_CARPET >> shift) & BYTE) * light);
  return (scale(RED_SHIFT) << RED_SHIFT) | (scale(GREEN_SHIFT) << GREEN_SHIFT) | scale(0);
}

function tread(id: string, from: Vec2, to: Vec2, step: number): FurnitureDef {
  return {
    id,
    pos: { x: (from.x + to.x) * HALF, z: (from.z + to.z) * HALF },
    size: { w: to.x - from.x, d: to.z - from.z, h: STAIRS.treadHeight },
    turns: FACES_SOUTH,
    blocks: "both",
    color: stepColor(step),
  };
}

function upperFlight(): FurnitureDef[] {
  const run = (STAIRS.landingNorth - STAIRS.top) / STAIRS.upperSteps;
  return Array.from({ length: STAIRS.upperSteps }, (_, i) =>
    tread(
      `stair_upper_${String(i + 1)}`,
      { x: STAIRS.west, z: STAIRS.top + i * run },
      { x: STAIRS.flightEast, z: STAIRS.top + (i + 1) * run },
      i + 1,
    ),
  );
}

function lowerFlight(): FurnitureDef[] {
  const run = (STAIRS.east - STAIRS.flightEast) / STAIRS.lowerSteps;
  const firstStep = STAIRS.upperSteps + 2;
  return Array.from({ length: STAIRS.lowerSteps }, (_, i) =>
    tread(
      `stair_lower_${String(i + 1)}`,
      { x: STAIRS.flightEast + i * run, z: STAIRS.landingNorth },
      { x: STAIRS.flightEast + (i + 1) * run, z: STAIRS.south },
      firstStep + i,
    ),
  );
}

/** A half wall with the white cap the photos show, as a wall piece and its cap. */
function halfWall(id: string, x: number, z: number, w: number, d: number): FurnitureDef[] {
  const over = HALF_WALL.capOverhang * 2;
  return [
    {
      id,
      pos: { x, z },
      size: { w, d, h: HALF_WALL.height },
      turns: FACES_SOUTH,
      blocks: "both",
      color: COLORS.halfWall,
    },
    {
      id: `${id}_cap`,
      pos: { x, z },
      size: { w: w + over, d: d + over, h: HALF_WALL.capHeight },
      turns: FACES_SOUTH,
      lift: HALF_WALL.height,
      color: COLORS.trim,
    },
  ];
}

const STAIRWELL: readonly FurnitureDef[] = [
  ...upperFlight(),
  tread(
    "stair_landing",
    { x: STAIRS.west, z: STAIRS.landingNorth },
    { x: STAIRS.flightEast, z: STAIRS.south },
    STAIRS.upperSteps + 1,
  ),
  ...lowerFlight(),
  // Along the east side of the upper flight, then turning east along the lower flight.
  ...halfWall(
    "stair_wall_east",
    STAIRS.flightEast + HALF_WALL.thick * HALF,
    (STAIRS.top + STAIRS.landingNorth) * HALF,
    HALF_WALL.thick,
    STAIRS.landingNorth - STAIRS.top,
  ),
  ...halfWall(
    "stair_wall_north",
    (STAIRS.flightEast + STAIRS.east) * HALF,
    STAIRS.landingNorth - HALF_WALL.thick * HALF,
    STAIRS.east - STAIRS.flightEast,
    HALF_WALL.thick,
  ),
];

const FOYER: readonly FurnitureDef[] = [
  ...STAIRWELL,
  {
    id: "coat_closet",
    prop: "coat_closet",
    pos: { x: 5.5, z: 8.8 },
    size: { w: 0.8, d: 1.2, h: 1.3 },
    turns: FACES_SOUTH,
    blocks: "both",
  },
  {
    id: "rug_foyer",
    pos: { x: 7, z: 8.1 },
    size: { w: 1.6, d: 1.6, h: 0.02 },
    turns: FACES_SOUTH,
    surface: "shagRug",
    round: true,
  },
  {
    id: "bench",
    prop: "bench",
    pos: { x: 7.8, z: 6.62 },
    size: { w: 1.2, d: 0.5, h: 0.5 },
    turns: FACES_SOUTH,
    blocks: "brother",
    hide: true,
  },
];

function bathPiece(
  id: string,
  prop: string,
  x: number,
  z: number,
  size: Size3,
  turns: Turns,
): FurnitureDef {
  return { id, prop, pos: { x, z }, size, turns, blocks: "both" };
}

const BEDROOM_WING: readonly FurnitureDef[] = [
  // Primary bedroom.
  {
    id: "big_bed",
    prop: "double_bed",
    pos: { x: 9.4, z: 0.45 },
    size: { w: 1.7, d: 2.1, h: 0.6 },
    turns: FACES_SOUTH,
    platformHeight: 0.5,
  },
  bathPiece("nightstand_west", "nightstand", 8.2, -0.3, { w: 0.45, d: 0.45, h: 0.5 }, FACES_SOUTH),
  bathPiece("nightstand_east", "nightstand", 10.6, -0.3, { w: 0.45, d: 0.45, h: 0.5 }, FACES_SOUTH),
  bathPiece("dresser", "dresser", 11.1, 2.2, { w: 0.45, d: 1.2, h: 0.9 }, FACES_WEST),
  // Walk-in closet.
  {
    id: "closet_shelf",
    prop: "closet_shelf",
    pos: { x: 8.9, z: 5.95 },
    size: { w: 1.2, d: 0.5, h: 0.5 },
    turns: FACES_NORTH,
    blocks: "brother",
    hide: true,
  },
  bathPiece("closet_box", "closet_box", 9.3, 4, { w: 0.45, d: 0.45, h: 0.4 }, FACES_SOUTH),
  // Primary bath.
  bathPiece("tub_primary", "bathtub", 10.5, 5.9, { w: 1.6, d: 0.7, h: 0.55 }, FACES_NORTH),
  bathPiece("toilet_primary", "toilet", 10.15, 4.8, { w: 0.45, d: 0.6, h: 0.75 }, FACES_EAST),
  bathPiece("sink_primary", "vanity", 11.12, 4.7, { w: 0.45, d: 0.7, h: 0.85 }, FACES_WEST),
  // Second bath.
  bathPiece("tub_hall", "bathtub", 10.3, 6.72, { w: 1.6, d: 0.7, h: 0.55 }, FACES_SOUTH),
  bathPiece("toilet_hall", "toilet", 11.05, 7.7, { w: 0.6, d: 0.45, h: 0.75 }, FACES_WEST),
  bathPiece("sink_hall", "vanity", 9.5, 8, { w: 0.7, d: 0.45, h: 0.85 }, FACES_NORTH),
  // Second bedroom.
  {
    id: "kid_bed",
    prop: "kid_bed",
    pos: { x: 10.8, z: 10.5 },
    size: { w: 1, d: 2.1, h: 0.55 },
    turns: FACES_SOUTH,
    platformHeight: 0.45,
  },
  {
    id: "rug_kid",
    pos: { x: 9.3, z: 10.4 },
    size: { w: 1.6, d: 1.3, h: 0.02 },
    turns: FACES_SOUTH,
    surface: "starRug",
  },
  {
    id: "desk",
    prop: "desk",
    pos: { x: 8.7, z: 11.7 },
    size: { w: 1.2, d: 0.6, h: 0.75 },
    turns: FACES_NORTH,
    blocks: "brother",
    hide: true,
  },
  bathPiece("bookcase_kid", "bookcase", 10.3, 8.62, { w: 1.2, d: 0.4, h: 0.9 }, FACES_SOUTH),
  {
    id: "teddy",
    prop: "teddy",
    pos: { x: 10.8, z: 9.75 },
    size: { w: 0.3, d: 0.25, h: 0.35 },
    turns: FACES_SOUTH,
    lift: 0.45,
  },
];

/** Shrubs along the side walls and flowers on the patio rail, all outside where cats can reach. */
const GARDEN: readonly FurnitureDef[] = [
  ...[1.2, 2.9, 6.4, 8.3].map((z, i) =>
    scenery(`bush_west_${String(i)}`, "garden_bush", -0.85, z, FACES_EAST),
  ),
  ...[0.4, 2.2, 5, 7.4, 10.6].map((z, i) =>
    scenery(`bush_east_${String(i)}`, "garden_bush", 12.25, z, FACES_WEST),
  ),
  scenery("planter_west", "rail_planter", 1.2, -1.97, FACES_NORTH, 0.42),
  scenery("planter_east", "rail_planter", 2.2, -1.97, FACES_NORTH, 0.42),
];

export const MAIN_FLOOR: HouseFloor = {
  id: "main",
  name: "Main floor",
  // Patio grid alignment: see docs/DESIGN.md#house-layout-and-navigation.
  bounds: { minX: 0, minZ: -1.95, maxX: 11.4, maxZ: 12.1 },
  floors: [
    { rect: { minX: 0, minZ: 0, maxX: 7, maxZ: 9.4 }, material: "wood" },
    { rect: { minX: 0, minZ: 9.4, maxX: 7.95, maxZ: 12.1 }, material: "concrete" },
    { rect: { minX: 0, minZ: 3.4, maxX: 3.1, maxZ: 9.4 }, material: "tile" },
    { rect: { minX: 3.1, minZ: 6.5, maxX: 4.1, maxZ: 9.4 }, material: "stairwell" },
    { rect: { minX: 4.1, minZ: 8.2, maxX: 5.1, maxZ: 9.4 }, material: "stairwell" },
    { rect: { minX: 7, minZ: 3.1, maxX: 8.2, maxZ: 6.3 }, material: "wood" },
    { rect: { minX: 7, minZ: 6.3, maxX: 8.8, maxZ: 9.4 }, material: "wood" },
    { rect: { minX: 5.9, minZ: 8.4, maxX: 7.95, maxZ: 9.4 }, material: "tile" },
    { rect: { minX: 7, minZ: -0.7, maxX: 11.4, maxZ: 3.1 }, material: "carpet" },
    { rect: { minX: 8.2, minZ: 3.1, maxX: 9.8, maxZ: 6.3 }, material: "carpet" },
    { rect: { minX: 9.8, minZ: 3.1, maxX: 11.4, maxZ: 6.3 }, material: "tile" },
    { rect: { minX: 8.8, minZ: 6.3, maxX: 11.4, maxZ: 8.3 }, material: "tile" },
    { rect: { minX: 7.95, minZ: 8.3, maxX: 11.4, maxZ: 12.1 }, material: "carpet" },
    { rect: { minX: 0.7, minZ: 0.1, maxX: 2.4, maxZ: 1 }, material: "sunbeam" },
    { rect: PATIO, material: "deck" },
  ],
  walls: [...OUTSIDE_WALLS, ...INSIDE_WALLS],
  furniture: [
    ...PATIO_RAILS,
    ...LIVING,
    ...DEN,
    ...KITCHEN,
    ...LAUNDRY,
    ...FOYER,
    ...BEDROOM_WING,
    ...GARDEN,
  ],
  fire: { x: 4.85, y: 0.12, z: 0.36 },
  napPoints: [
    { id: "sunbeam", name: "Sunbeam", pos: { x: 1.5, z: 0.6 }, height: 0 },
    { id: "fireplace", name: "Fireplace", pos: { x: 4.85, z: 1.05 }, height: 0 },
    { id: "couch", name: "Couch", pos: { x: 6.45, z: 2.4 }, height: 0.42 },
    { id: "counter_bed", name: "Counter bed", pos: { x: 2.4, z: 3.87 }, height: 0.95 },
    { id: "food_bowl", name: "Food bowl", pos: { x: 1.6, z: 6.3 }, height: 0 },
    { id: "dryer", name: "Warm dryer", pos: { x: 0.45, z: 8.35 }, height: 0.95 },
    { id: "foyer_rug", name: "Shag rug", pos: { x: 7, z: 8.1 }, height: 0 },
    { id: "big_bed", name: "Big bed", pos: { x: 9.4, z: 0.7 }, height: 0.5 },
    { id: "kid_bed", name: "Kid's bed", pos: { x: 10.8, z: 10.8 }, height: 0.45 },
  ],
  treatSpawns: [
    { id: "treat_kitchen", pos: { x: 1.4, z: 5.3 } },
    { id: "treat_table", pos: { x: 1.6, z: 2 } },
    { id: "treat_tv", pos: { x: 4.85, z: 1.7 } },
    { id: "treat_foyer", pos: { x: 6.3, z: 7 } },
    { id: "treat_closet", pos: { x: 8.9, z: 4.6 } },
    { id: "treat_bedroom", pos: { x: 9.3, z: 10.4 } },
    { id: "treat_patio", pos: { x: 1.7, z: -1 } },
  ],
  knockables: [
    { id: "cup", name: "coffee cup", pos: { x: 1.75, z: 3.87 }, height: 0.95, look: "cup" },
    { id: "remote", name: "TV remote", pos: { x: 3.55, z: 1.5 }, height: 0.65, look: "remote" },
    { id: "toy_mouse", name: "toy mouse", pos: { x: 5.6, z: 5.4 }, height: 0, look: "toy" },
  ],
  mischief: [
    { id: "swat_arwen", label: "Swat Arwen", cat: "brother", goal: { kind: "swat" } },
    {
      id: "knock_cup",
      label: "Knock the cup off the counter",
      cat: "brother",
      goal: { kind: "knock", knockableId: "cup" },
    },
    {
      id: "claim_couch",
      label: "Claim the couch",
      cat: "brother",
      goal: { kind: "claim", pointId: "couch" },
    },
    {
      id: "bat_mouse",
      label: "Bat the toy mouse",
      cat: "brother",
      goal: { kind: "knock", knockableId: "toy_mouse" },
    },
    {
      id: "own_four",
      label: "Hold 4 spots at once",
      cat: "brother",
      goal: { kind: "own_count", count: 4 },
    },
    {
      id: "tease_aragorn",
      label: "Hide near Aragorn for 5 seconds",
      cat: "sister",
      goal: { kind: "tease", seconds: 5 },
    },
    {
      id: "table_treat",
      label: "Sneak the treat under the table",
      cat: "sister",
      goal: { kind: "treat", treatId: "treat_table" },
    },
    {
      id: "knock_remote",
      label: "Knock the remote off the covered table",
      cat: "sister",
      goal: { kind: "knock", knockableId: "remote" },
    },
    {
      id: "claim_sunbeam",
      label: "Nap in the sunbeam",
      cat: "sister",
      goal: { kind: "claim", pointId: "sunbeam" },
    },
    {
      id: "claim_counter_bed",
      label: "Take the bed on the counter",
      cat: "sister",
      goal: { kind: "claim", pointId: "counter_bed" },
    },
  ],
  spawn: { brother: { x: 5.2, z: 5.2 }, sister: { x: 4, z: 5 } },
  // In through the open half of the slider, round the den and living room, and back out.
  bird: {
    patio: PATIO,
    door: { x: 2.1, z: 0.35 },
    outside: { x: 1.7, z: -1.4 },
    perches: [
      { pos: { x: 2.86, z: 0.44 }, height: 0.82 },
      { pos: { x: 4.85, z: 0.3 }, height: 1.27 },
      { pos: { x: 6.9, z: 2.4 }, height: 0.88 },
      { pos: { x: 5.35, z: 2.4 }, height: 0.47 },
      { pos: { x: 1.6, z: 2 }, height: 0.78 },
    ],
  },
};
