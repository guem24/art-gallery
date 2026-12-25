import type { Painting } from "@/db/queries";

/**
 * Every gallery is a long hall divided into bays. One bay = one painting per
 * side, so architecture (pilasters, piers, windows) placed on bay boundaries
 * can never collide with the art, however many works an artist has.
 *
 * World convention: metres, floor at y=0, room centred on the origin, the
 * visitor enters at +z and looks towards the hero wall at -z.
 */
export interface RoomSpec {
  /** clear width between the long walls */
  width: number;
  /** height where the long walls stop (vaults may rise above) */
  height: number;
  /** length of one bay along the hall */
  bay: number;
  /** plain wall before the first and after the last bay */
  margin: number;
  /** height of the painting centres */
  hang: number;
  /** largest canvas that fits a bay */
  maxW: number;
  maxH: number;
}

export type WallName = "back" | "left" | "right" | "front";

export interface Slot {
  painting: Painting;
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
  wall: WallName;
}

export interface Room extends RoomSpec {
  length: number;
  bays: number;
  halfW: number;
  halfL: number;
  /** z of each bay centre, from the hero wall to the entrance */
  bayCentres: number[];
  /** z of the bay boundaries, bays + 1 of them */
  bayEdges: number[];
  slots: Slot[];
  /** bay sides without a painting - free for furniture */
  empty: { side: -1 | 1; z: number }[];
}

export const WALL_ROTATION: Record<WallName, number> = {
  back: 0,
  left: Math.PI / 2,
  front: Math.PI,
  right: -Math.PI / 2,
};

const MIN_BAYS = 3;
/** from this many works on, the hero wall carries a triptych */
const TRIPTYCH_FROM = 9;
const HERO_SCALE = 1.2;

function fit(p: Painting, maxW: number, maxH: number) {
  const aspect = p.widthPx && p.heightPx ? p.widthPx / p.heightPx : 0.78;
  const height = Math.min(maxH, maxW / aspect);
  return { width: height * aspect, height };
}

export function layoutRoom(paintings: Painting[], spec: RoomSpec): Room {
  const sideHero = paintings.length >= TRIPTYCH_FROM && spec.width >= 9;
  const heroCount = Math.min(paintings.length, sideHero ? 3 : 1);
  const rest = paintings.slice(heroCount);
  const bays = Math.max(MIN_BAYS, Math.ceil(rest.length / 2));
  const length = bays * spec.bay + spec.margin * 2;
  const halfW = spec.width / 2;
  const halfL = length / 2;
  const bayEdges = Array.from({ length: bays + 1 }, (_, i) => -halfL + spec.margin + i * spec.bay);
  const bayCentres = bayEdges.slice(0, -1).map((z) => z + spec.bay / 2);

  const slots: Slot[] = [];
  const pitch = spec.width / 3;
  paintings.slice(0, heroCount).forEach((painting, i) => {
    // the most important work hangs in the middle, flanked by the next two
    const x = [0, -1, 1][i] * pitch;
    const hero = i === 0;
    const maxW = sideHero ? pitch - (hero ? 0.7 : 1.1) : spec.maxW * HERO_SCALE;
    slots.push({
      painting,
      position: [x, spec.hang + (hero ? 0.08 : 0), -halfL],
      rotationY: WALL_ROTATION.back,
      wall: "back",
      ...fit(painting, maxW, spec.maxH * (hero ? HERO_SCALE : 1)),
    });
  });

  const empty: Room["empty"] = [];
  for (let i = 0; i < bays * 2; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    // fill from the entrance so nobody walks past bare bays first
    const z = bayCentres[bays - 1 - Math.floor(i / 2)];
    const painting = rest[i];
    if (!painting) {
      empty.push({ side, z });
      continue;
    }
    const wall = side < 0 ? "left" : "right";
    slots.push({
      painting,
      position: [side * halfW, spec.hang, z],
      rotationY: WALL_ROTATION[wall],
      wall,
      ...fit(painting, spec.maxW, spec.maxH),
    });
  }

  return { ...spec, length, bays, halfW, halfL, bayCentres, bayEdges, slots, empty };
}

/** Order for the guided walk: down the left wall, across the hero wall, back up the right. */
export function tourOrder(room: Room): Slot[] {
  const on = (w: WallName) => room.slots.filter((s) => s.wall === w);
  return [
    ...on("left").sort((a, b) => b.position[2] - a.position[2]),
    ...on("back").sort((a, b) => a.position[0] - b.position[0]),
    ...on("right").sort((a, b) => a.position[2] - b.position[2]),
  ];
}

/** Solid things the visitor cannot walk through. */
export type Collider =
  | { kind: "circle"; x: number; z: number; r: number }
  | { kind: "box"; x: number; z: number; hx: number; hz: number };

const BODY = 0.32;

/** Pushes a position out of the colliders and keeps it inside the hall. */
export function resolvePosition(x: number, z: number, room: Room, colliders: Collider[]) {
  for (const c of colliders) {
    const dx = x - c.x;
    const dz = z - c.z;
    if (c.kind === "circle") {
      const min = c.r + BODY;
      const d = Math.hypot(dx, dz);
      if (d < min) {
        const k = d > 1e-4 ? min / d : 0;
        x = d > 1e-4 ? c.x + dx * k : c.x + min;
        z = d > 1e-4 ? c.z + dz * k : c.z;
      }
    } else {
      const ox = c.hx + BODY - Math.abs(dx);
      const oz = c.hz + BODY - Math.abs(dz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) x += dx < 0 ? -ox : ox;
        else z += dz < 0 ? -oz : oz;
      }
    }
  }
  const limX = room.halfW - 0.75;
  const limZ = room.halfL - 0.75;
  return {
    x: Math.min(limX, Math.max(-limX, x)),
    z: Math.min(limZ, Math.max(-limZ, z)),
  };
}
