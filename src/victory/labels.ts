import * as THREE from "three";
import { disc, fill, newSheet, oval, type Sheet } from "../render/canvasKit";

/** The two printed things in the victory scenes: the tuna tin and the morning paper. Drawn here, like the rugs. */

const SEED = 7;
const HALF = 0.5;
const QUARTER = 0.25;

const TIN = {
  width: 2048,
  height: 344,
  red: "#c81e1e",
  darkRed: "#8f1010",
  yellow: "#ffd23c",
  white: "#fffaf0",
  green: "#3f8f3a",
  tuna: "#2c4a7c",
  bandShare: 0.12,
} as const;

/** Text sizes and places, as shares of the label's height. */
const TIN_TEXT = {
  korean: "900 128px 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif",
  maker: "800 50px 'Avenir Next', 'Segoe UI', sans-serif",
  english: "800 42px 'Avenir Next', 'Segoe UI', sans-serif",
  makerY: 0.25,
  koreanY: 0.55,
  englishY: 0.84,
  pepperOut: 335,
  pepperY: 0.52,
} as const;

const PEPPER = { long: 104, thick: 27, turn: 0.75, stemUp: 74, stemOut: 70, stem: 17 } as const;

function texture(sheet: Sheet): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(sheet.ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = ANISOTROPY;
  return map;
}
const ANISOTROPY = 8;

function write(sheet: Sheet, words: string, font: string, color: string, x: number, y: number) {
  const { ctx } = sheet;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(words, x, y);
}

function pepper(sheet: Sheet, x: number, side: number): void {
  const y = sheet.height * TIN_TEXT.pepperY;
  const turn = side * PEPPER.turn;
  oval(sheet, { x, y, rx: PEPPER.long, ry: PEPPER.thick, turn }, TIN.yellow);
  const inner = PEPPER.thick * HALF;
  oval(sheet, { x, y, rx: PEPPER.long - inner, ry: PEPPER.thick - inner, turn }, TIN.red);
  disc(sheet, x + side * PEPPER.stemOut, y + PEPPER.stemUp, PEPPER.stem, TIN.green);
}

/** One face of the label; the tin has one at the front and one at the back. */
function tinFace(sheet: Sheet, x: number): void {
  const { height } = sheet;
  write(sheet, "ARAGORN'S BEST", TIN_TEXT.maker, TIN.yellow, x, height * TIN_TEXT.makerY);
  write(sheet, "고추참치", TIN_TEXT.korean, TIN.white, x, height * TIN_TEXT.koreanY);
  write(sheet, "HOT PEPPER TUNA", TIN_TEXT.english, TIN.yellow, x, height * TIN_TEXT.englishY);
  pepper(sheet, x - TIN_TEXT.pepperOut, 1);
  pepper(sheet, x + TIN_TEXT.pepperOut, -1);
}

/** Wraps once round the tin; the front is the middle of the picture. */
export function tinLabel(): THREE.Texture {
  const sheet = newSheet(TIN.width, TIN.height, SEED);
  fill(sheet, TIN.red);
  const band = TIN.height * TIN.bandShare;
  sheet.ctx.fillStyle = TIN.darkRed;
  sheet.ctx.fillRect(0, 0, TIN.width, band);
  sheet.ctx.fillRect(0, TIN.height - band, TIN.width, band);
  for (const x of [0, HALF, 1]) tinFace(sheet, x * TIN.width);
  return texture(sheet);
}

const PAPER = {
  width: 1024,
  height: 720,
  white: "#efeadd",
  ink: "#26221d",
  grey: "#8d877b",
  title: "700 84px Georgia, 'Times New Roman', serif",
  headline: "700 62px Georgia, 'Times New Roman', serif",
  titleY: 74,
  ruleY: 128,
  headlineY: 190,
  ruleThick: 5,
  textTop: 260,
  lineEvery: 20,
  lineThick: 7,
  columns: 6,
  margin: 28,
  gutter: 22,
  shortest: 0.55,
} as const;

function column(sheet: Sheet, x: number, width: number): void {
  for (let y = PAPER.textTop; y < PAPER.height - PAPER.margin; y += PAPER.lineEvery) {
    const share = PAPER.shortest + sheet.rand() * (1 - PAPER.shortest);
    sheet.ctx.fillRect(x, y, width * share, PAPER.lineThick);
  }
}

/** The front page the bathroom's occupant is behind. */
export function frontPage(): THREE.Texture {
  const sheet = newSheet(PAPER.width, PAPER.height, SEED);
  fill(sheet, PAPER.white);
  const middle = PAPER.width * HALF;
  write(sheet, "The Daily Mews", PAPER.title, PAPER.ink, middle, PAPER.titleY);
  sheet.ctx.fillRect(
    PAPER.margin,
    PAPER.ruleY,
    PAPER.width - PAPER.margin - PAPER.margin,
    PAPER.ruleThick,
  );
  write(sheet, "ARWEN WINS", PAPER.headline, PAPER.ink, PAPER.width * QUARTER, PAPER.headlineY);
  sheet.ctx.fillStyle = PAPER.grey;
  const pitch = (PAPER.width - PAPER.margin) / PAPER.columns;
  for (let i = 0; i < PAPER.columns; i += 1) {
    column(sheet, PAPER.margin + i * pitch, pitch - PAPER.gutter);
  }
  return texture(sheet);
}
