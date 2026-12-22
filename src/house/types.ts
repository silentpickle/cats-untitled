import type {
  BirdPathDef,
  Blocks,
  KnockableDef,
  MischiefDef,
  NapPointDef,
  Rect,
  TreatSpawnDef,
  Vec2,
} from "../sim/types";

/** Quarter turns clockwise seen from above; 0 means the piece's front faces +z (toward the camera). */
export type Turns = 0 | 1 | 2 | 3;

export interface Size3 {
  /** Along x after turning. */
  readonly w: number;
  /** Along z after turning. */
  readonly d: number;
  readonly h: number;
}

export interface FurnitureDef {
  readonly id: string;
  /**
   * Model drawn for it (`public/assets/house/<prop>.glb`), at the size it was made. `size` is only the
   * footprint and height the rules use. Without one it is drawn as a box of `size`.
   */
  readonly prop?: string;
  /** Rules only: something else draws it (one perch of the cat tree, one wing of the island). */
  readonly unseen?: true;
  readonly pos: Vec2;
  readonly size: Size3;
  readonly turns: Turns;
  /** Height of the base above the floor (a TV on its stand). */
  readonly lift?: number;
  /** Who it stops. Omitted means cats pass through or over it. */
  readonly blocks?: Blocks;
  /** Cats standing inside its footprint are raised to this height (couch seat, counter top). */
  readonly platformHeight?: number;
  /** The sister counts as hidden inside its footprint. */
  readonly hide?: boolean;
  /** Box colour when there is no model. */
  readonly color?: number;
  /** An oval filling the footprint rather than a box (the round rugs). */
  readonly round?: true;
  /** Hangs in pleats rather than flat (curtains). */
  readonly pleated?: true;
  /** A drawn pattern on a plain box (a rug, a throw, a painting) in place of its flat colour. */
  readonly surface?: SurfaceName;
}

/** Patterns drawn from the house photos (render/surfaces.ts). */
export type SurfaceName =
  | "hardwood"
  | "tile"
  | "carpet"
  | "concrete"
  | "grass"
  | "deck"
  | "granite"
  | "vintageRug"
  | "diamondRug"
  | "shagRug"
  | "starRug"
  | "floralCurtain"
  | "treePainting"
  | "catPainting";

/**
 * `catDoor` is a two-panel sliding door left half open: the panel at the `to` end stands slid back over
 * the fixed one at the `from` end, on the outside track, and cats walk through the `to` half.
 */
export type WallKind = "wall" | "window" | "slider" | "door" | "catDoor";

/** Axis-aligned wall segment. */
export interface WallDef {
  readonly from: Vec2;
  readonly to: Vec2;
  readonly kind: WallKind;
  /** Drawn as a low curb so the camera sees past it. */
  readonly cutaway?: boolean;
}

export type FloorMaterial =
  "carpet" | "tile" | "wood" | "concrete" | "stairwell" | "sunbeam" | "deck";

export interface FloorAreaDef {
  readonly rect: Rect;
  readonly material: FloorMaterial;
}

export interface NapPointPlacement extends NapPointDef {
  /** Height of the marker (0 on the floor, seat height on a couch). */
  readonly height: number;
}

export type KnockableLook = "cup" | "remote" | "toy";

export interface KnockablePlacement extends KnockableDef {
  /** Height of whatever it stands on. */
  readonly height: number;
  readonly look: KnockableLook;
}

/** A place the bird lands, and how high off the floor (a table top, the cat tree). */
export interface PerchPlacement {
  readonly pos: Vec2;
  readonly height: number;
}

export interface BirdPathPlacement extends Omit<BirdPathDef, "perches"> {
  readonly perches: readonly PerchPlacement[];
}

export interface HouseFloor {
  readonly id: string;
  readonly name: string;
  readonly bounds: Rect;
  readonly floors: readonly FloorAreaDef[];
  readonly walls: readonly WallDef[];
  readonly furniture: readonly FurnitureDef[];
  /** Where the flames burn: the middle of the grate. */
  readonly fire: { readonly x: number; readonly y: number; readonly z: number };
  readonly napPoints: readonly NapPointPlacement[];
  readonly treatSpawns: readonly TreatSpawnDef[];
  readonly knockables: readonly KnockablePlacement[];
  readonly mischief: readonly MischiefDef[];
  readonly spawn: { readonly brother: Vec2; readonly sister: Vec2 };
  /** Where a bird can follow Aragorn in; omitted for a house shut to the outside. */
  readonly bird?: BirdPathPlacement;
}
