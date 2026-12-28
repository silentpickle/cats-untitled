import { between, fill, pick, shade, soften, speckle, type Sheet } from "./canvasKit";

/**
 * Hard surfaces from the photos: dark cherry planks, beige porcelain tile, granite counters, carpet,
 * the garage's concrete, the lawn and the patio deck.
 */

const HARDWOOD = {
  plankPx: 64,
  seamPx: 2,
  minLengthPx: 340,
  maxLengthPx: 760,
  colors: ["#5b2f20", "#633423", "#6b3926", "#74402a", "#7d472f", "#533027", "#6f3b2a"],
  seam: "#2a130c",
  spread: 0.012,
  grainLines: 16,
  grainAlpha: 0.13,
  grainStepPx: 14,
  grainWobblePx: 1,
  grainWaveRadiansPerPx: 1.5,
  grainDark: "#1d0b06",
  sheenAlpha: 0.08,
  sheen: "#d89a72",
} as const;

function grain(sheet: Sheet, x: number, y: number, length: number): void {
  const { ctx, rand } = sheet;
  ctx.globalAlpha = HARDWOOD.grainAlpha;
  ctx.strokeStyle = HARDWOOD.grainDark;
  for (let i = 0; i < HARDWOOD.grainLines; i += 1) {
    const gx = x + rand() * (HARDWOOD.plankPx - HARDWOOD.seamPx);
    const phase = rand() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    for (let step = 0; step <= length; step += HARDWOOD.grainStepPx) {
      const wobble =
        Math.sin(phase + step * HARDWOOD.grainWaveRadiansPerPx) * HARDWOOD.grainWobblePx;
      ctx.lineTo(gx + wobble, y + step);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = HARDWOOD.sheenAlpha;
  ctx.fillStyle = HARDWOOD.sheen;
  ctx.fillRect(x, y, (HARDWOOD.plankPx - HARDWOOD.seamPx) * between(rand, 0, 1), length);
  ctx.globalAlpha = 1;
}

function plank(sheet: Sheet, x: number, y: number, length: number): void {
  const color = shade(sheet.rand, pick(sheet.rand, HARDWOOD.colors), HARDWOOD.spread);
  for (const top of [y, y - sheet.height]) {
    sheet.ctx.fillStyle = color;
    sheet.ctx.fillRect(x, top, HARDWOOD.plankPx - HARDWOOD.seamPx, length - HARDWOOD.seamPx);
    grain(sheet, x, top, length - HARDWOOD.seamPx);
  }
}

/** Planks run along the canvas's height, which lies along z: away from the camera, as in the photos. */
export function hardwood(sheet: Sheet): void {
  fill(sheet, HARDWOOD.seam);
  for (let x = 0; x < sheet.width; x += HARDWOOD.plankPx) {
    const start = sheet.rand() * sheet.height;
    let y = start;
    while (y < start + sheet.height) {
      const length = between(sheet.rand, HARDWOOD.minLengthPx, HARDWOOD.maxLengthPx);
      plank(sheet, x, y, length);
      y += length;
    }
  }
}

const TILE = {
  /** A running bond: each row of long tiles starts half a tile along from the last. */
  across: 2,
  down: 4,
  groutPx: 7,
  colors: ["#b3a899", "#aba193", "#bbb0a0", "#a79c8d", "#b0a69a"],
  spread: 0.012,
  grout: "#857b6e",
  clouds: { colors: ["#c8bdac", "#968b7d", "#bcae9b"], count: 260, maxRadius: 34, alpha: 0.07 },
  mottle: { colors: ["#9c9182", "#cfc5b5", "#8f8476"], count: 5200, maxRadius: 5, alpha: 0.13 },
} as const;

const HALF = 0.5;

function tileRow(sheet: Sheet, row: number): void {
  const wide = sheet.width / TILE.across;
  const tall = sheet.height / TILE.down;
  const shift = row % TILE.across === 0 ? 0 : -wide * HALF;
  const colors = Array.from({ length: TILE.across }, () =>
    shade(sheet.rand, pick(sheet.rand, TILE.colors), TILE.spread),
  );
  for (let col = 0; col <= TILE.across; col += 1) {
    // The tile cut by the right edge is the same one that starts the row, so the pattern repeats.
    sheet.ctx.fillStyle = colors[col % TILE.across] ?? TILE.grout;
    sheet.ctx.fillRect(shift + col * wide, row * tall, wide - TILE.groutPx, tall - TILE.groutPx);
  }
}

/** Stone-look porcelain: warm grey rectangles, clouded and lightly pitted. */
export function tile(sheet: Sheet): void {
  fill(sheet, TILE.grout);
  for (let row = 0; row < TILE.down; row += 1) {
    tileRow(sheet, row);
  }
  soften(sheet, TILE.clouds);
  speckle(sheet, TILE.mottle);
}

const CARPET = {
  base: "#d3c8b4",
  pile: { colors: ["#bfb39c", "#e4dbc9", "#c9bda6"], count: 9000, maxRadius: 2, alpha: 0.5 },
} as const;

export function carpet(sheet: Sheet): void {
  fill(sheet, CARPET.base);
  speckle(sheet, CARPET.pile);
}

const CONCRETE = {
  base: "#77787c",
  grit: { colors: ["#5f6064", "#8e8f93", "#6c6a66"], count: 5000, maxRadius: 3, alpha: 0.35 },
} as const;

export function concrete(sheet: Sheet): void {
  fill(sheet, CONCRETE.base);
  speckle(sheet, CONCRETE.grit);
}

const GRANITE = {
  base: "#a9a7a3",
  cloud: {
    colors: ["#d8d6d1", "#7d7b79", "#c6c1b8", "#5d5c5d"],
    count: 340,
    maxRadius: 30,
    alpha: 0.2,
  },
  flecks: {
    colors: ["#232223", "#3a3838", "#f1efe9", "#dcd8cf", "#7a6a5a"],
    count: 3200,
    maxRadius: 5,
    alpha: 0.6,
  },
} as const;

export function granite(sheet: Sheet): void {
  fill(sheet, GRANITE.base);
  soften(sheet, GRANITE.cloud);
  speckle(sheet, GRANITE.flecks);
}

const GRASS = {
  base: "#5d8a3a",
  blades: {
    colors: ["#4a7530", "#6f9d45", "#7fae52", "#3f6527", "#8bb85e"],
    count: 9000,
    maxRadius: 2,
    alpha: 0.7,
  },
  clover: { colors: ["#557f35", "#68943f"], count: 120, maxRadius: 9, alpha: 0.35 },
} as const;

/** The lawn outside: mown grass with a few darker clover patches. */
export function grass(sheet: Sheet): void {
  fill(sheet, GRASS.base);
  speckle(sheet, GRASS.clover);
  speckle(sheet, GRASS.blades);
}

const DECK = {
  boardPx: 56,
  gapPx: 6,
  gap: "#2a120c",
  colors: ["#8f3a2a", "#9c4130", "#a54a36", "#88352a", "#963d2d"],
  spread: 0.03,
  grain: { colors: ["#6e2a1e", "#b25a44"], count: 1400, maxRadius: 2, alpha: 0.3 },
  nail: "#3a1d16",
  nailPx: 3,
  nailInsetPx: 10,
} as const;

/** The patio: wide boards stained brick red, running across it with dark gaps between. */
export function deck(sheet: Sheet): void {
  fill(sheet, DECK.gap);
  const { ctx, rand } = sheet;
  for (let y = 0; y < sheet.height; y += DECK.boardPx) {
    ctx.fillStyle = shade(rand, pick(rand, DECK.colors), DECK.spread);
    ctx.fillRect(0, y, sheet.width, DECK.boardPx - DECK.gapPx);
    ctx.fillStyle = DECK.nail;
    const mid = y + (DECK.boardPx - DECK.gapPx) * HALF;
    ctx.fillRect(DECK.nailInsetPx, mid, DECK.nailPx, DECK.nailPx);
    ctx.fillRect(sheet.width - DECK.nailInsetPx, mid, DECK.nailPx, DECK.nailPx);
  }
  speckle(sheet, DECK.grain);
}
