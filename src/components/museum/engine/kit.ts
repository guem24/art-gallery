import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { WALL_ROTATION, type Room, type WallName } from "./layout";

export type Opening =
  | { kind: "rect"; x: number; y: number; w: number; h: number }
  /** round-headed: h is the total height including the semicircle */
  | { kind: "round"; x: number; y: number; w: number; h: number }
  /** gothic, two-centred head: h is the total height */
  | { kind: "pointed"; x: number; y: number; w: number; h: number }
  /** x, y = centre, w = diameter */
  | { kind: "circle"; x: number; y: number; w: number; h: number };

type Pt = [number, number];

/** Outline of an opening, counter-clockwise, grown by `grow` metres. */
export function openingOutline(o: Opening, grow = 0): Pt[] {
  const w = o.w / 2 + grow;
  const x = o.x;
  const N = 14;
  if (o.kind === "circle") {
    return Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      return [x + Math.cos(a) * w, o.y + Math.sin(a) * w] as Pt;
    });
  }
  const y0 = o.y - grow;
  if (o.kind === "rect") {
    const y1 = o.y + o.h + grow;
    return [[x - w, y0], [x + w, y0], [x + w, y1], [x - w, y1]];
  }
  const pts: Pt[] = [[x - w, y0], [x + w, y0]];
  if (o.kind === "round") {
    const spring = o.y + o.h - o.w / 2;
    for (let i = 0; i <= N * 2; i++) {
      const a = (i / (N * 2)) * Math.PI;
      pts.push([x + Math.cos(a) * w, spring + Math.sin(a) * w]);
    }
    return pts;
  }
  // equilateral pointed arch: each side is an arc centred on the far springer
  const rise = (o.w / 2) * Math.sqrt(3);
  const spring = o.y + o.h - rise;
  const R = o.w + grow;
  const end = Math.acos(o.w / 2 / R);
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * end;
    pts.push([x - o.w / 2 + Math.cos(a) * R, spring + Math.sin(a) * R]);
  }
  for (let i = N - 1; i >= 0; i--) {
    const a = (i / N) * end;
    pts.push([x + o.w / 2 - Math.cos(a) * R, spring + Math.sin(a) * R]);
  }
  return pts;
}

const toPath = <T extends THREE.Path>(path: T, pts: Pt[]): T => {
  pts.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
};

/**
 * Collects geometry per material and merges it, so a whole building costs one
 * draw call per material. Texture coordinates are derived from world position
 * in metres: brick is brick-sized on every surface, with no per-mesh tuning.
 */
export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  /** Glazed openings in world space - the engine sends light shafts through them. */
  readonly windows: { outline: THREE.Vector3[]; inward: THREE.Vector3 }[] = [];

  /** Soft shadows on the floor under built-in furniture. */
  readonly contacts: { matrix: THREE.Matrix4; w: number; d: number }[] = [];

  constructor(public room: Room) {}

  /** Grounds something of footprint w x d standing at x, z. */
  contact(w: number, d: number, x: number, z: number, y = 0) {
    const matrix = this.stack[this.stack.length - 1].clone().multiply(new THREE.Matrix4().makeTranslation(x, y + 0.004, z));
    this.contacts.push({ matrix, w: w * 1.25 + 0.3, d: d * 1.25 + 0.3 });
  }

  /** Declares an opening of the current wall frame as a source of daylight. */
  daylight(o: Opening) {
    const m = this.stack[this.stack.length - 1];
    this.windows.push({
      outline: openingOutline(o).map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(m)),
      inward: new THREE.Vector3(0, 0, 1).transformDirection(m),
    });
  }

  /** Runs `fn` with everything it adds transformed by `m`. */
  at(m: THREE.Matrix4, fn: () => void) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn();
    this.stack.pop();
  }

  move(x: number, y: number, z: number, rotationY: number, fn: () => void) {
    this.at(new THREE.Matrix4().makeRotationY(rotationY).setPosition(x, y, z), fn);
  }

  /**
   * Local frame of a wall: x runs along it (0 = middle), y is up and z points
   * into the room.
   */
  wall(name: WallName, fn: (length: number) => void) {
    const { halfW, halfL, width, length } = this.room;
    const pos: Record<WallName, [number, number]> = {
      back: [0, -halfL],
      front: [0, halfL],
      left: [-halfW, 0],
      right: [halfW, 0],
    };
    const [x, z] = pos[name];
    this.move(x, 0, z, WALL_ROTATION[name], () =>
      fn(name === "back" || name === "front" ? width : length)
    );
  }

  /** Both long walls; `localX` converts a world z into the wall's own x. */
  sides(fn: (localX: (z: number) => number, name: "left" | "right", length: number) => void) {
    for (const name of ["left", "right"] as const) {
      const sign = name === "left" ? -1 : 1;
      this.wall(name, (length) => fn((z) => sign * z, name, length));
    }
  }

  add(mat: string, geo: THREE.BufferGeometry, m?: THREE.Matrix4, uv: "world" | "own" = "world") {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes))
      if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (m) g.applyMatrix4(m);
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    if (uv === "world" || !g.attributes.uv) g = worldUV(g);
    const list = this.parts.get(mat);
    if (list) list.push(g);
    else this.parts.set(mat, [g]);
    geo.dispose();
  }

  box(mat: string, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
    this.add(mat, new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
  }

  /** Square-section bar between two points: beams, struts, glazing bars. */
  bar(mat: string, a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, w: number, h = w) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const m = new THREE.Matrix4().lookAt(from, to, Math.abs(to.y - from.y) > from.distanceTo(to) * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    m.setPosition(from.clone().add(to).multiplyScalar(0.5));
    this.add(mat, new THREE.BoxGeometry(w, h, from.distanceTo(to)), m);
  }

  cylinder(mat: string, rTop: number, rBottom: number, h: number, x: number, y: number, z: number, seg = 24) {
    this.add(mat, new THREE.CylinderGeometry(rTop, rBottom, h, seg), new THREE.Matrix4().makeTranslation(x, y, z));
  }

  sphere(mat: string, r: number, x: number, y: number, z: number, seg = 20) {
    this.add(mat, new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), new THREE.Matrix4().makeTranslation(x, y, z));
  }

  /** Turned profile [radius, height][] around a vertical axis. */
  lathe(mat: string, profile: Pt[], x: number, y: number, z: number, seg = 28) {
    this.add(
      mat,
      new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0001), h)), seg),
      new THREE.Matrix4().makeTranslation(x, y, z)
    );
  }

  /** Extrudes a 2D outline in the local xy plane from z0 to z1. */
  slab(mat: string, outline: Pt[], z0: number, z1: number, holes: Pt[][] = []) {
    const shape = toPath(new THREE.Shape(), outline);
    shape.holes = holes.map((h) => toPath(new THREE.Path(), h));
    this.add(
      mat,
      new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments: 1 }),
      new THREE.Matrix4().makeTranslation(0, 0, z0)
    );
  }

  /** A straight wall in the current wall frame, 0.5 m thick, with openings. */
  wallPanel(mat: string, length: number, y0: number, y1: number, openings: Opening[] = [], thickness = 0.5, x = 0) {
    this.slab(
      mat,
      [[x - length / 2, y0], [x + length / 2, y0], [x + length / 2, y1], [x - length / 2, y1]],
      -thickness,
      0,
      openings.map((o) => openingOutline(o))
    );
  }

  /** Raised moulding around an opening. Drops the sill when `open` is set. */
  surround(mat: string, o: Opening, width: number, depth: number, open = false) {
    const inner = openingOutline(o);
    const outer = openingOutline(o, width);
    if (open) {
      outer[0][1] = o.y;
      outer[1][1] = o.y;
      inner[0][1] = o.y - 0.001;
      inner[1][1] = o.y - 0.001;
      // walk the outer edge, then back along the inner edge
      this.slab(mat, [...outer.slice(1), outer[0], inner[0], ...inner.slice(1).reverse()], 0, depth);
      return;
    }
    this.slab(mat, outer, 0, depth, [inner]);
  }

  /** Profile [out, up][] run horizontally along the current wall frame. */
  moulding(mat: string, profile: Pt[], length: number, y: number, x = 0, z = 0) {
    const shape = toPath(new THREE.Shape(), profile);
    const g = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
    // shape x -> wall z (out), shape y -> up, depth -> along the wall
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(-1, 0, 0)
    );
    m.setPosition(x + length / 2, y, z);
    this.add(mat, g, m);
  }

  /** Same moulding on all four walls. */
  mouldingAround(mat: string, profile: Pt[], y: number, skip: WallName[] = []) {
    for (const w of ["back", "left", "right", "front"] as const)
      if (!skip.includes(w)) this.wall(w, (len) => this.moulding(mat, profile, len, y));
  }

  /** Rectangular raised frame on a wall (boiserie, wainscot panels). */
  panelFrame(mat: string, x: number, y: number, w: number, h: number, bar = 0.05, depth = 0.03, z = 0) {
    const o: Opening = { kind: "rect", x, y: y - h / 2 + bar, w: w - bar * 2, h: h - bar * 2 };
    this.move(0, 0, z, 0, () => this.surround(mat, o, bar, depth));
  }

  tube(mat: string, points: THREE.Vector3[], r: number, seg = 6, steps = points.length * 2) {
    this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps, r, seg));
  }

  /** Height field over the xz plane: vaults, coves, dunes. */
  surface(
    mat: string,
    x0: number, x1: number, z0: number, z1: number,
    nx: number, nz: number,
    height: (x: number, z: number) => number,
    flip = false
  ) {
    const g = new THREE.PlaneGeometry(1, 1, nx, nz);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = x0 + (p.getX(i) + 0.5) * (x1 - x0);
      const z = z0 + (0.5 - p.getY(i)) * (z1 - z0);
      p.setXYZ(i, x, height(x, z), z);
    }
    if (flip) {
      const idx = g.index!;
      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i);
        idx.setX(i, idx.getX(i + 1));
        idx.setX(i + 1, a);
      }
    }
    g.computeVertexNormals();
    this.add(mat, g);
  }

  build(): Map<string, THREE.BufferGeometry> {
    const out = new Map<string, THREE.BufferGeometry>();
    this.parts.forEach((list, mat) => {
      const merged = mergeGeometries(list);
      if (!merged) throw new Error(`could not merge geometry for "${mat}"`);
      list.forEach((g) => g.dispose());
      out.set(mat, merged);
    });
    this.parts.clear();
    return out;
  }
}

/** Projects each triangle along its dominant axis; u, v end up in metres. */
function worldUV(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    const nx = Math.abs(b.x), ny = Math.abs(b.y), nz = Math.abs(b.z);
    for (let k = i; k < i + 3; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
      const horizontal = ny >= nx && ny >= nz;
      uv[k * 2] = horizontal ? x : nx > nz ? z : x;
      uv[k * 2 + 1] = horizontal ? z : y;
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}
