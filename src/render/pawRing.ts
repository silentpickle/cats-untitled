import * as THREE from "three";
import { disc, newSheet, oval, type Oval, type Sheet } from "./canvasKit";

const PX = 256;
const HALF = 0.5;
const WHITE = "#ffffff";
const RING = { radius: 0.92, line: 0.07, glow: 0.1, glowAlpha: 0.35 } as const;

/** One big pad and four toes, as shares of the half-width from the middle. */
const PAD: Oval = { x: 0, y: 0.2, rx: 0.27, ry: 0.21, turn: 0 };
const TOES: readonly Oval[] = [
  { x: -0.35, y: -0.06, rx: 0.095, ry: 0.13, turn: -0.35 },
  { x: -0.13, y: -0.25, rx: 0.1, ry: 0.14, turn: -0.1 },
  { x: 0.13, y: -0.25, rx: 0.1, ry: 0.14, turn: 0.1 },
  { x: 0.35, y: -0.06, rx: 0.095, ry: 0.13, turn: 0.35 },
];

function circle(sheet: Sheet, line: number, alpha: number): void {
  const { ctx } = sheet;
  const half = PX * HALF;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = line * half;
  ctx.beginPath();
  ctx.arc(half, half, (RING.radius - RING.line * HALF) * half, 0, Math.PI + Math.PI);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function pad(sheet: Sheet, shape: Oval): void {
  const half = PX * HALF;
  const { x, y, rx, ry, turn } = shape;
  oval(
    sheet,
    { x: half + x * half, y: half + y * half, rx: rx * half, ry: ry * half, turn },
    WHITE,
  );
}

function asTexture(sheet: Sheet): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(sheet.ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The mark on a nap spot: a soft-edged ring round a paw print, white so it can be tinted. */
export function pawRingTexture(): THREE.CanvasTexture {
  const sheet = newSheet(PX, PX, 1);
  circle(sheet, RING.line + RING.glow, RING.glowAlpha);
  circle(sheet, RING.line, 1);
  [PAD, ...TOES].forEach((shape) => {
    pad(sheet, shape);
  });
  return asTexture(sheet);
}

/** A round soft dot, for dust in the light. */
export function softDotTexture(): THREE.CanvasTexture {
  const sheet = newSheet(PX, PX, 1);
  const half = PX * HALF;
  const glow = sheet.ctx.createRadialGradient(half, half, 0, half, half, half);
  glow.addColorStop(0, WHITE);
  glow.addColorStop(1, "transparent");
  disc(sheet, half, half, half, WHITE);
  sheet.ctx.globalCompositeOperation = "source-in";
  sheet.ctx.fillStyle = glow;
  sheet.ctx.fillRect(0, 0, PX, PX);
  return asTexture(sheet);
}
