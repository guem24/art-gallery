import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Kit, Opening } from "./kit";

type Profile = [number, number][];

export const PROFILE = {
  skirting: [[0, 0], [0.045, 0], [0.045, 0.16], [0.03, 0.18], [0.03, 0.2], [0, 0.21]],
  plain: [[0, 0], [0.025, 0], [0.025, 0.12], [0, 0.12]],
  rail: [[0, 0], [0.03, 0.01], [0.055, 0.04], [0.055, 0.065], [0.03, 0.08], [0, 0.085]],
  cornice: [[0, 0], [0.04, 0], [0.04, 0.05], [0.07, 0.07], [0.1, 0.13], [0.17, 0.19], [0.24, 0.21], [0.24, 0.27], [0.27, 0.3], [0, 0.3]],
  entablature: [[0, 0], [0.08, 0], [0.08, 0.12], [0.1, 0.12], [0.1, 0.26], [0.08, 0.28], [0.08, 0.5], [0.14, 0.53], [0.2, 0.6], [0.34, 0.64], [0.34, 0.72], [0.38, 0.76], [0, 0.76]],
  string: [[0, 0], [0.05, 0.04], [0.1, 0.06], [0.1, 0.13], [0, 0.2]],
} satisfies Record<string, Profile>;

/* ---------- doors ---------------------------------------------------------- */

/** Served locally: the default label font comes from a third-party CDN. */
export const LABEL_FONT = "/fonts/inter-latin.woff";

export const DOOR = { w: 1.5, h: 2.75 } as const;
export const SIDE_DOOR = { w: 1.05, h: 2.3 } as const;
/** x of the doors to the neighbouring artists, in world coordinates */
export const sideDoorX = (halfW: number) => Math.min(3.1, halfW - 1.35);

/**
 * The entrance wall every hall shares: a double door back to the timeline and
 * one door on either side to the previous and next artist.
 */
export function entranceWall(
  k: Kit,
  o: { wall: string; trim: string; door: string; knob: string; top: number; windows?: Opening[]; kind?: "rect" | "round" | "pointed" }
) {
  const kind = o.kind ?? "rect";
  const sx = sideDoorX(k.room.halfW);
  const doors: Opening[] = [
    { kind, x: 0, y: 0, ...DOOR },
    { kind, x: -sx, y: 0, ...SIDE_DOOR },
    { kind, x: sx, y: 0, ...SIDE_DOOR },
  ];
  k.wall("front", (len) => {
    k.wallPanel(o.wall, len, 0, o.top, [...doors, ...(o.windows ?? [])]);
    o.windows?.forEach((w) => k.daylight(w));
    doors.forEach((d, i) => {
      k.surround(o.trim, d, 0.13, 0.07, true);
      k.box(o.door, d.w + 0.06, d.h + 0.02, 0.06, d.x, d.h / 2, -0.2);
      const leaves = i === 0 ? [-d.w / 4, d.w / 4] : [0];
      const lw = i === 0 ? d.w / 2 : d.w;
      for (const lx of leaves) {
        const inset = lw - 0.2;
        k.panelFrame(o.door, d.x + lx, 0.62, inset, 0.8, 0.045, 0.03, -0.17);
        k.panelFrame(o.door, d.x + lx, 1.52, inset, 0.78, 0.045, 0.03, -0.17);
      }
      if (i === 0) k.box(o.door, 0.03, d.h, 0.05, d.x, d.h / 2, -0.155);
      for (const kx of i === 0 ? [-0.09, 0.09] : [d.w / 2 - 0.13]) k.sphere(o.knob, 0.032, d.x + kx, 1.05, -0.12, 14);
    });
  });
}

/* ---------- classical order ------------------------------------------------ */

export function column(k: Kit, mat: string, x: number, z: number, h: number, r: number, fluted = true) {
  const base = r * 0.9;
  const cap = r * 1.1;
  k.contact(r * 2.9, r * 2.9, x, z);
  k.box(mat, r * 2.9, base * 0.4, r * 2.9, x, base * 0.2, z);
  k.lathe(mat, [[0, base * 0.4], [r * 1.38, base * 0.4], [r * 1.42, base * 0.55], [r * 1.34, base * 0.68], [r * 1.16, base * 0.74], [r * 1.24, base * 0.86], [r * 1.16, base], [r, base * 1.05]], x, 0, z);
  const shaft = h - base - cap;
  if (fluted) {
    const N = 20;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < N * 6; i++) {
      const a = (i / (N * 6)) * Math.PI * 2;
      const rr = r * (1 - 0.07 * Math.abs(Math.sin((a * N) / 2)));
      pts.push(new THREE.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
    }
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: shaft, bevelEnabled: false, steps: 6 });
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    // entasis: the shaft narrows towards the top
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / shaft;
      const s = 1 - 0.15 * t * t;
      p.setX(i, p.getX(i) * s);
      p.setZ(i, p.getZ(i) * s);
    }
    k.add(mat, g, new THREE.Matrix4().makeTranslation(x, base, z));
  } else {
    k.cylinder(mat, r * 0.86, r, shaft, x, base + shaft / 2, z, 28);
  }
  const y = h - cap;
  k.lathe(mat, [[r * 0.86, 0], [r * 0.96, cap * 0.12], [r * 0.9, cap * 0.2], [r * 0.95, cap * 0.35], [r * 1.3, cap * 0.62], [r * 1.34, cap * 0.7], [0, cap * 0.7]], x, y, z);
  k.box(mat, r * 2.8, cap * 0.32, r * 2.8, x, h - cap * 0.16, z);
}

/** Flat pilaster in the current wall frame. */
export function pilaster(k: Kit, mat: string, x: number, h: number, w: number, d = 0.1) {
  k.box(mat, w + 0.1, 0.22, d + 0.06, x, 0.11, d / 2);
  k.box(mat, w + 0.05, 0.08, d + 0.03, x, 0.26, d / 2);
  k.box(mat, w, h - 0.62, d, x, 0.3 + (h - 0.62) / 2, d / 2);
  k.box(mat, w + 0.04, 0.05, d + 0.03, x, h - 0.33, d / 2);
  k.box(mat, w + 0.08, 0.14, d + 0.05, x, h - 0.22, d / 2);
  k.box(mat, w + 0.16, 0.15, d + 0.1, x, h - 0.075, d / 2);
}

/* ---------- ceilings -------------------------------------------------------- */

/** Height of an equilateral pointed arch, 1 at the crown and 0 at t = ±1. */
export const pointedArch = (t: number) => Math.sqrt(Math.max(0, 4 - (Math.min(1, Math.abs(t)) + 1) ** 2)) / Math.sqrt(3);

/** Four-part gothic vaults, one per bay, with diagonal and transverse ribs. */
export function ribVault(k: Kit, mat: string, rib: string, spring: number, rise: number) {
  const { halfW, halfL, bayEdges, margin } = k.room;
  const across = (x: number) => pointedArch(x / halfW);
  const cells: [number, number][] = bayEdges.slice(0, -1).map((z, i) => [z, bayEdges[i + 1]]);
  if (margin > 0.8) cells.unshift([-halfL, bayEdges[0]]), cells.push([bayEdges[bayEdges.length - 1], halfL]);
  const y = (x: number, z: number, a: number, b: number) =>
    spring + rise * Math.max(across(x), pointedArch(((z - a) / (b - a)) * 2 - 1));
  const pts = (n: number, f: (t: number) => THREE.Vector3) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  for (const [a, b] of cells) {
    k.surface(mat, -halfW, halfW, a, b, 30, 22, (x, z) => y(x, z, a, b), true);
    for (const s of [1, -1])
      k.tube(rib, pts(22, (t) => {
        const x = -halfW + t * halfW * 2;
        const z = s > 0 ? a + t * (b - a) : b - t * (b - a);
        return new THREE.Vector3(x, y(x, z, a, b) - 0.02, z);
      }), 0.065);
    k.sphere(rib, 0.15, 0, spring + rise - 0.04, (a + b) / 2);
  }
  for (const z of cells.flat().filter((v, i, all) => all.indexOf(v) === i))
    k.tube(rib, pts(24, (t) => {
      const x = -halfW + t * halfW * 2;
      return new THREE.Vector3(x, spring + rise * across(x) - 0.03, z);
    }), 0.105, 8);
}

/** Semicircular (or flatter) barrel vault with coffers and an open skylight. */
export function barrelVault(k: Kit, mat: string, rib: string, spring: number, rise: number, coffer: number, skylight = 0) {
  const { halfW, halfL, length } = k.room;
  const at = (a: number): [number, number] => [Math.cos(a) * halfW, spring + Math.sin(a) * rise];
  const gap = skylight ? Math.asin(Math.min(1, skylight / 2 / halfW)) : 0;
  const ranges = gap ? [[0, Math.PI / 2 - gap], [Math.PI / 2 + gap, Math.PI]] : [[0, Math.PI]];
  for (const [a0, a1] of ranges) {
    const N = 20;
    const outer: Profile = [];
    const inner: Profile = [];
    for (let i = 0; i <= N; i++) {
      const [x, y] = at(a0 + ((a1 - a0) * i) / N);
      inner.push([x, y]);
      outer.push([x * 1.05, spring + (y - spring) * 1.07 + 0.12]);
    }
    k.slab(mat, [...inner, ...outer.reverse()], -halfL - 0.3, halfL + 0.3);
    // longitudinal ribs
    const rows = Math.max(3, Math.round(((a1 - a0) * (halfW + rise)) / 2 / coffer));
    for (let i = 0; i <= rows; i++) {
      const a = a0 + ((a1 - a0) * i) / rows;
      const [x, y] = at(a);
      k.at(new THREE.Matrix4().makeRotationZ(a).setPosition(x, y, 0), () => k.box(rib, 0.16, 0.16, length, 0, 0, 0));
    }
    // transverse ribs
    const n = Math.round(length / coffer);
    for (let j = 0; j <= n; j++) {
      const z = -halfL + (j / n) * length;
      const ring = inner.map(([x, y]) => [x * 0.985, spring + (y - spring) * 0.97] as [number, number]);
      k.slab(rib, [...ring, ...[...inner].reverse()], z - 0.08, z + 0.08);
    }
  }
}

/** Flat ceiling made of crossing beams with sunken panels. */
export function cofferedCeiling(k: Kit, panel: string, beam: string, y: number, cell: number, depth = 0.3, w = 0.2) {
  const { width, length, halfW, halfL } = k.room;
  k.box(panel, width + 1, 0.12, length + 1, 0, y + depth + 0.06, 0);
  const nx = Math.max(2, Math.round(width / cell));
  const nz = Math.max(2, Math.round(length / cell));
  for (let i = 0; i <= nx; i++) k.box(beam, w, depth, length, -halfW + (i / nx) * width, y + depth / 2, 0);
  for (let j = 0; j <= nz; j++) k.box(beam, width, depth * 0.96, w, 0, y + depth / 2 + 0.01, -halfL + (j / nz) * length);
  return { nx, nz, cellX: width / nx, cellZ: length / nz };
}

/** Cross beams with joists above them. */
export function beamCeiling(k: Kit, boards: string, beam: string, y: number, spacing: number, size = 0.26) {
  const { width, length, halfW, halfL } = k.room;
  k.box(boards, width + 1, 0.1, length + 1, 0, y + size + 0.17, 0);
  const n = Math.round(length / spacing);
  for (let i = 0; i <= n; i++) k.box(beam, width + 0.4, size, size * 0.85, 0, y + size / 2, -halfL + (i / n) * length);
  const m = Math.round(width / 0.62);
  for (let i = 0; i <= m; i++) k.box(beam, 0.09, 0.13, length, -halfW + (i / m) * width, y + size + 0.06, 0);
}

/* ---------- windows ---------------------------------------------------------- */

/** Glazing bars for a rectangular or arched opening, in the wall frame. */
export function glazing(k: Kit, mat: string, o: Opening, cols: number, rows: number, bar = 0.035, z = -0.22) {
  const spring = o.kind === "round" ? o.h - o.w / 2 : o.h;
  const topAt = (x: number) =>
    o.kind === "round" ? spring + Math.sqrt(Math.max(0, (o.w / 2) ** 2 - x * x)) : o.h;
  for (let i = 0; i <= cols; i++) {
    const x = -o.w / 2 + (i / cols) * o.w;
    const edge = i === 0 || i === cols;
    const h = edge ? spring : topAt(x);
    if (h > 0.02) k.box(mat, edge ? bar * 2 : bar, h, bar * 1.4, o.x + x, o.y + h / 2, z);
  }
  for (let j = 0; j <= rows; j++) {
    const y = rows ? (j / rows) * spring : 0;
    k.box(mat, o.w, j === 0 ? bar * 2 : bar, bar * 1.4, o.x, o.y + y, z);
  }
}

/** Gathered curtains either side of an opening, in the wall frame. */
export function curtains(k: Kit, cloth: string, rod: string, o: Opening, drop = 0) {
  const top = o.y + o.h + 0.22;
  const bottom = drop;
  for (const s of [-1, 1]) {
    const x0 = o.x + s * (o.w / 2 + 0.24);
    const wide = 0.56;
    const N = 44;
    const front: Profile = [];
    const back: Profile = [];
    for (let i = 0; i <= N; i++) {
      const x = x0 - wide / 2 + (i / N) * wide;
      const d = 0.13 + Math.sin(i * 0.95) * 0.035 + Math.sin(i * 0.41 + 1) * 0.02;
      front.push([x, d]);
      back.push([x, d - 0.025]);
    }
    const g = new THREE.ExtrudeGeometry(
      new THREE.Shape([...front, ...back.reverse()].map(([a, b]) => new THREE.Vector2(a, b))),
      { depth: top - bottom, bevelEnabled: false }
    );
    // shape y becomes depth from the wall, extrusion becomes height
    k.add(cloth, g, new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)).setPosition(0, top, 0));
  }
  k.bar(rod, [o.x - o.w / 2 - 0.65, top + 0.02, 0.14], [o.x + o.w / 2 + 0.65, top + 0.02, 0.14], 0.045);
  for (const s of [-1, 1]) k.sphere(rod, 0.05, o.x + s * (o.w / 2 + 0.68), top + 0.02, 0.14, 12);
}

/* ---------- furniture that is easier to build than to download ---------------- */

export function plinth(k: Kit, mat: string, x: number, z: number, h: number, w: number) {
  k.contact(w * 1.2, w * 1.2, x, z);
  k.box(mat, w * 1.2, 0.1, w * 1.2, x, 0.05, z);
  k.box(mat, w * 1.08, 0.05, w * 1.08, x, 0.125, z);
  k.box(mat, w, h - 0.25, w, x, 0.15 + (h - 0.25) / 2, z);
  k.box(mat, w * 1.14, 0.1, w * 1.14, x, h - 0.05, z);
}

/** Simple museum bench; `along` runs its long side down the hall. */
export function bench(k: Kit, seat: string, leg: string, x: number, z: number, len = 2, along = true) {
  k.move(x, 0, z, along ? Math.PI / 2 : 0, () => {
    k.contact(len, 0.52, 0, 0);
    // a cushion that is plump in the middle, on a rail and four turned legs
    const cushion = new RoundedBoxGeometry(len, 0.13, 0.54, 5, 0.05);
    const p = cushion.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) <= 0) continue;
      const u = p.getX(i) / (len / 2);
      const v = p.getZ(i) / 0.27;
      p.setY(i, p.getY(i) + 0.022 * (1 - u ** 4) * (1 - v * v));
    }
    cushion.computeVertexNormals();
    k.add(seat, cushion, new THREE.Matrix4().makeTranslation(0, 0.425, 0));
    k.box(leg, len - 0.08, 0.055, 0.46, 0, 0.335, 0);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        k.lathe(leg, [[0, 0], [0.024, 0], [0.028, 0.03], [0.019, 0.05], [0.036, 0.2], [0.04, 0.25], [0.026, 0.275], [0.042, 0.31]], sx * (len / 2 - 0.13), 0, sz * 0.17, 14);
  });
}

export function candle(k: Kit, wax: string, flame: string, x: number, y: number, z: number, h = 0.16) {
  k.cylinder(wax, 0.018, 0.02, h, x, y + h / 2, z, 10);
  k.lathe(flame, [[0, 0], [0.011, 0.012], [0.013, 0.025], [0.006, 0.05], [0, 0.066]], x, y + h + 0.006, z, 8);
}

/** Wrought-iron wheel with candles, hung on chains. */
export function candleWheel(k: Kit, iron: string, wax: string, flame: string, z: number, y: number, top: number, r = 0.8, n = 10) {
  const ring = new THREE.TorusGeometry(r, 0.028, 8, 48);
  k.add(iron, ring, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, y, z));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const p: THREE.Vector3Tuple = [Math.cos(a) * r, y, z + Math.sin(a) * r];
    k.bar(iron, [0, y, z], p, 0.03);
    k.bar(iron, p, [0, y + 1, z], 0.014);
  }
  k.bar(iron, [0, y + 1, z], [0, top, z], 0.018);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const zz = z + Math.sin(a) * r;
    k.cylinder(iron, 0.055, 0.03, 0.035, x, y + 0.045, zz, 12);
    candle(k, wax, flame, x, y + 0.06, zz);
  }
}
