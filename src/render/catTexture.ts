import * as THREE from "three";

/**
 * The stock cat is an orange tabby. This repaints its texture so the fur is black, the muzzle, belly and
 * socks a soft charcoal, the ears still pink, and the eyes big and yellow. Arwen also gets her white fleck.
 */

const CHANNELS = 4;
const FULL_TURN = Math.PI + Math.PI;

interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

const FUR: Rgb = { r: 35, g: 34, b: 43 };
const CHARCOAL: Rgb = { r: 66, g: 64, b: 76 };
const ROSE: Rgb = { r: 196, g: 112, b: 128 };
/** Mouth and closed-eye lines: paler than the fur, or they would vanish into it. */
const LINE: Rgb = { r: 136, g: 128, b: 134 };

/** Where the stock colours sit, for telling fur, cream, pink and drawn lines apart. */
const STOCK = {
  lineRed: 140,
  pinkRedOverGreen: 65,
  furBlueShare: 0.5,
  furBlue: 75,
  creamBlueRange: 150,
  creamRedOverGreen: 20,
  creamFade: 60,
} as const;

/** The texture's own size; the shapes below are placed in these pixels. The face is upside down in it. */
const SHEET = 2048;
/** Drawn at half size: plenty for a cat this big on screen, and quick to repaint. */
const PAINT_SIZE = 1024;

interface Oval {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
}

const EYES: readonly Oval[] = [
  { x: 869, y: 478, rx: 74, ry: 98 },
  { x: 1178, y: 478, rx: 74, ry: 98 },
];
const PUPIL = { rx: 42, ry: 72 } as const;
/** Highlights, relative to the eye's centre. */
const GLINTS: readonly Oval[] = [
  { x: 28, y: 40, rx: 23, ry: 26 },
  { x: -26, y: -44, rx: 11, ry: 12 },
];
const EYE_LOW = "#f4ee7c";
const EYE_HIGH = "#c9a92c";
const PUPIL_COLOR = "#100d13";
const WHITE = "#ffffff";
const FLECK: Oval = { x: 1536, y: 1790, rx: 74, ry: 80 };
const FLECK_COLOR = "#f4f1ec";

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

function mix(from: Rgb, to: Rgb, share: number): Rgb {
  const blend = (a: number, b: number): number => a + (b - a) * share;
  return { r: blend(from.r, to.r), g: blend(from.g, to.g), b: blend(from.b, to.b) };
}

/** 0 for fur up to 1 for the inner ears; the soft cheek blush falls low between. */
function pinkness(c: Rgb): number {
  if (c.r - c.g < STOCK.pinkRedOverGreen) {
    return 0;
  }
  const share = clamp01((c.b / Math.max(c.g, 1) - STOCK.furBlueShare) / STOCK.furBlueShare);
  return share * share;
}

/** 0 for fur up to 1 for the cream muzzle, belly and socks. */
function creaminess(c: Rgb): number {
  const pale = clamp01((c.b - STOCK.furBlue) / STOCK.creamBlueRange);
  const warm = clamp01((c.r - c.g - STOCK.creamRedOverGreen) / STOCK.creamFade);
  return pale * (1 - warm);
}

export function blackCatColor(c: Rgb): Rgb {
  if (c.r < STOCK.lineRed) {
    return LINE;
  }
  return mix(mix(FUR, CHARCOAL, creaminess(c)), ROSE, pinkness(c));
}

function repaint(pixels: Uint8ClampedArray): void {
  for (let i = 0; i < pixels.length; i += CHANNELS) {
    const next = blackCatColor({
      r: pixels[i] ?? 0,
      g: pixels[i + 1] ?? 0,
      b: pixels[i + 1 + 1] ?? 0,
    });
    pixels[i] = next.r;
    pixels[i + 1] = next.g;
    pixels[i + 1 + 1] = next.b;
  }
}

function fillOval(context: CanvasRenderingContext2D, oval: Oval, fill: string | CanvasGradient) {
  context.beginPath();
  context.ellipse(oval.x, oval.y, oval.rx, oval.ry, 0, 0, FULL_TURN);
  context.fillStyle = fill;
  context.fill();
}

function drawEye(context: CanvasRenderingContext2D, eye: Oval): void {
  const iris = context.createLinearGradient(0, eye.y - eye.ry, 0, eye.y + eye.ry);
  iris.addColorStop(0, EYE_LOW);
  iris.addColorStop(1, EYE_HIGH);
  fillOval(context, eye, iris);
  fillOval(context, { ...eye, ...PUPIL }, PUPIL_COLOR);
  for (const glint of GLINTS) {
    fillOval(context, { ...glint, x: eye.x + glint.x, y: eye.y + glint.y }, WHITE);
  }
}

/** `fleck` adds the sister's tiny white chest patch. */
export function blackCatTexture(source: THREE.Texture, fleck: boolean): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = PAINT_SIZE;
  canvas.height = PAINT_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    return source;
  }
  context.drawImage(source.image as CanvasImageSource, 0, 0, PAINT_SIZE, PAINT_SIZE);
  const data = context.getImageData(0, 0, PAINT_SIZE, PAINT_SIZE);
  repaint(data.data);
  context.putImageData(data, 0, 0);
  context.scale(PAINT_SIZE / SHEET, PAINT_SIZE / SHEET);
  EYES.forEach((eye) => {
    drawEye(context, eye);
  });
  if (fleck) {
    fillOval(context, FLECK, FLECK_COLOR);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = source.flipY;
  texture.colorSpace = source.colorSpace;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  return texture;
}
