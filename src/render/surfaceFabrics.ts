import {
  FULL_TURN,
  between,
  disc,
  fill,
  oval,
  pick,
  soften,
  speckle,
  wrapped,
  type Sheet,
} from "./canvasKit";

/** Cloth from the photos: the rugs and the curtains. */

const HALF = 0.5;

const DIAMONDS = {
  base: "#33343a",
  line: "#c9c6bd",
  across: 7,
  linePx: 9,
  star: 0.2,
  wear: { colors: ["#4a4b52", "#26272c", "#8a8881"], count: 14000, maxRadius: 4, alpha: 0.4 },
} as const;

/** Lines slanting one way across the whole sheet, meeting their own ends at its edges. */
function lattice(sheet: Sheet, lean: number): void {
  const { ctx, width, height } = sheet;
  const step = width / DIAMONDS.across;
  for (let k = -DIAMONDS.across; k <= DIAMONDS.across + DIAMONDS.across; k += 1) {
    ctx.beginPath();
    ctx.moveTo(k * step, 0);
    ctx.lineTo(k * step + lean * width, height);
    ctx.stroke();
  }
}

/** The round rug under the dining table: charcoal with a worn cream diamond lattice and a star in each. */
export function diamondRug(sheet: Sheet): void {
  fill(sheet, DIAMONDS.base);
  sheet.ctx.strokeStyle = DIAMONDS.line;
  sheet.ctx.lineWidth = DIAMONDS.linePx;
  lattice(sheet, 1);
  lattice(sheet, -1);
  const step = sheet.width / DIAMONDS.across;
  const size = step * DIAMONDS.star;
  sheet.ctx.fillStyle = DIAMONDS.line;
  for (let col = 0; col <= DIAMONDS.across; col += 1) {
    for (let row = 0; row <= DIAMONDS.across; row += 1) {
      sheet.ctx.fillRect(col * step - size * HALF, (row + HALF) * step - size * HALF, size, size);
    }
  }
  speckle(sheet, DIAMONDS.wear);
}

const SHAG = {
  base: "#cfc6b6",
  clumps: { colors: ["#e6dfd1", "#b5ab99", "#ded5c4"], count: 1500, maxRadius: 16, alpha: 0.35 },
  strands: { colors: ["#f1ebdf", "#a59b89", "#d8cfbe"], count: 16000, maxRadius: 5, alpha: 0.5 },
} as const;

/** The thick cream shag rug by the front door. */
export function shagRug(sheet: Sheet): void {
  fill(sheet, SHAG.base);
  soften(sheet, SHAG.clumps);
  speckle(sheet, SHAG.strands);
}

const STARS = {
  base: "#3d6aa8",
  border: "#f2e6c4",
  borderPx: 22,
  star: "#f6d978",
  count: 22,
  points: 5,
  outer: 26,
  inner: 0.45,
  pile: { colors: ["#335c96", "#4a79b8"], count: 9000, maxRadius: 4, alpha: 0.4 },
} as const;

function star(sheet: Sheet, x: number, y: number, spin: number): void {
  const { ctx } = sheet;
  const corners = STARS.points + STARS.points;
  ctx.fillStyle = STARS.star;
  ctx.beginPath();
  for (let i = 0; i < corners; i += 1) {
    const radius = STARS.outer * (i % (1 + 1) === 0 ? 1 : STARS.inner);
    const angle = spin + (i / corners) * FULL_TURN;
    ctx.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  ctx.fill();
}

/** The night-sky rug in the second bedroom. */
export function starRug(sheet: Sheet): void {
  fill(sheet, STARS.base);
  speckle(sheet, STARS.pile);
  for (let i = 0; i < STARS.count; i += 1) {
    star(sheet, sheet.rand() * sheet.width, sheet.rand() * sheet.height, sheet.rand() * FULL_TURN);
  }
  sheet.ctx.strokeStyle = STARS.border;
  sheet.ctx.lineWidth = STARS.borderPx;
  sheet.ctx.strokeRect(0, 0, sheet.width, sheet.height);
}

const RUG = {
  base: "#6a7fa1",
  border: { colors: ["#2f3d63", "#b07a8f", "#d9d0bf"], widthPx: 14 },
  blotches: { colors: ["#2f3d63", "#8fa3c2", "#b07a8f", "#4d6b8c"], count: 70, maxRadius: 60 },
  blotchAlpha: 0.35,
  wear: { colors: ["#ddd5c4", "#c9a1b0", "#a7b6cf"], count: 6000, maxRadius: 4, alpha: 0.35 },
} as const;

function rugBorder(sheet: Sheet): void {
  const { ctx } = sheet;
  RUG.border.colors.forEach((color, band) => {
    const inset = band * RUG.border.widthPx + RUG.border.widthPx * HALF;
    ctx.strokeStyle = color;
    ctx.lineWidth = RUG.border.widthPx;
    ctx.strokeRect(inset, inset, sheet.width - inset - inset, sheet.height - inset - inset);
  });
}

/** The faded, distressed blue rug under the coffee table. */
export function vintageRug(sheet: Sheet): void {
  fill(sheet, RUG.base);
  sheet.ctx.globalAlpha = RUG.blotchAlpha;
  for (let i = 0; i < RUG.blotches.count; i += 1) {
    const shape = {
      x: sheet.rand() * sheet.width,
      y: sheet.rand() * sheet.height,
      rx: between(sheet.rand, RUG.blotches.maxRadius * HALF, RUG.blotches.maxRadius),
      ry: between(sheet.rand, RUG.blotches.maxRadius * HALF * HALF, RUG.blotches.maxRadius * HALF),
      turn: sheet.rand() * Math.PI,
    };
    oval(sheet, shape, pick(sheet.rand, RUG.blotches.colors));
  }
  sheet.ctx.globalAlpha = 1;
  rugBorder(sheet);
  speckle(sheet, RUG.wear);
}

interface Flower {
  readonly petals: readonly string[];
  readonly middle: string;
  readonly leaf: string;
  readonly radius: number;
}

const PETALS = 5;
const PETAL_REACH = 0.9;
const PETAL_SIZE = 0.6;
const MIDDLE_SIZE = 0.4;
const LEAF = { reach: 1.5, long: 0.9, wide: 0.35 } as const;

function flower(sheet: Sheet, x: number, y: number, look: Flower): void {
  const color = pick(sheet.rand, look.petals);
  const spin = sheet.rand() * Math.PI;
  const leafShape = {
    x: x + look.radius * LEAF.reach,
    y: y + look.radius * HALF,
    rx: look.radius * LEAF.long,
    ry: look.radius * LEAF.wide,
    turn: spin,
  };
  oval(sheet, leafShape, look.leaf);
  for (let p = 0; p < PETALS; p += 1) {
    const angle = spin + (p / PETALS) * FULL_TURN;
    const px = x + Math.cos(angle) * look.radius * PETAL_REACH;
    const py = y + Math.sin(angle) * look.radius * PETAL_REACH;
    disc(sheet, px, py, look.radius * PETAL_SIZE, color);
  }
  disc(sheet, x, y, look.radius * MIDDLE_SIZE, look.middle);
}

function scatterFlowers(sheet: Sheet, count: number, look: Flower): void {
  for (let i = 0; i < count; i += 1) {
    const x = sheet.rand() * sheet.width;
    const y = sheet.rand() * sheet.height;
    wrapped(sheet, x, y, (wx, wy) => {
      flower(sheet, wx, wy, look);
    });
  }
}

const CURTAIN = {
  base: "#f3efe5",
  count: 9,
  look: {
    petals: ["#2f5597", "#5d82c0", "#203f78"],
    middle: "#e9e2cf",
    leaf: "#7f9cc9",
    radius: 16,
  },
} as const;

/** White curtains with big blue flowers, either side of the living-room windows. */
export function floralCurtain(sheet: Sheet): void {
  fill(sheet, CURTAIN.base);
  scatterFlowers(sheet, CURTAIN.count, CURTAIN.look);
}
