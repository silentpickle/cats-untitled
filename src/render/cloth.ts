import * as THREE from "three";
import type { Size3 } from "../house/types";

const HALF = 0.5;

const PLEATS = { perMetre: 13, depth: 0.42, gather: 0.12, segmentsPerPleat: 10, rows: 8 } as const;

/**
 * A curtain hanging in pleats: a sheet folded in and out along its width, the folds opening toward the hem.
 * It fills the given size, standing on y = 0 and centred on x and z.
 */
export function pleatedSheet(size: Size3): THREE.BufferGeometry {
  const pleats = Math.max(1, Math.round(size.w * PLEATS.perMetre));
  const sheet = new THREE.PlaneGeometry(
    size.w,
    size.h,
    pleats * PLEATS.segmentsPerPleat,
    PLEATS.rows,
  );
  const at = sheet.getAttribute("position");
  for (let i = 0; i < at.count; i += 1) {
    const across = at.getX(i) / size.w;
    const down = HALF - at.getY(i) / size.h;
    const fold = Math.sin(across * pleats * Math.PI * (1 + 1));
    const open = 1 - PLEATS.gather * Math.sin(down * Math.PI);
    at.setXYZ(
      i,
      at.getX(i) * open,
      at.getY(i) + size.h * HALF,
      fold * size.d * PLEATS.depth * (HALF + down),
    );
  }
  sheet.computeVertexNormals();
  return sheet;
}

const ROUND_SEGMENTS = 64;

/** An oval rug filling the footprint, its pattern stretched once across the top. */
export function ovalRug(size: Size3): THREE.BufferGeometry {
  const rug = new THREE.CylinderGeometry(HALF, HALF, 1, ROUND_SEGMENTS);
  rug.scale(size.w, size.h, size.d);
  return rug.translate(0, size.h * HALF, 0);
}
