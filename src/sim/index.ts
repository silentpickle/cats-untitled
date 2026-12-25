// The game rules' front door for the code that plays them. Tests and close neighbours may import a file directly.
export * from "./types";
export { createGame } from "./create";
export { step } from "./step";
export { aiInput } from "./ai";
export { buildNavGrid, buildNavs } from "./nav";
export type { NavGrid } from "./nav";
export { IDLE_INPUT, otherCat } from "./stateOps";
export type { WalkGoal } from "./walkTo";
export { planWalk, walkInput } from "./walkTo";
