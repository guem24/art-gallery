import * as THREE from "three";
import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { PROFILE, bench, entranceWall, glazing } from "../engine/parts";
import type { Epoch } from "../engine/types";

const WALL = 3.55;
const RISE = 3.1;

/** A winter garden: white iron and glass, plants, and the light itself. */
const impressionism: Epoch = {
  room: { width: 10.4, height: WALL, bay: 4.1, margin: 1.9, hang: 1.75, maxW: 2.5, maxH: 1.75 },
  floor: { tex: "interior_tiles", tile: 2.6, color: "#a99a82", polish: 0.3, rough: 0.6 },
  materials: {
    wall: { tex: "plastered_wall_04", tile: 3, color: "#dedbd0", relief: 0.4 },
    iron: { color: "#f0f1ea", rough: 0.45, metal: 0.1 },
    stone: { tex: "plastered_wall_04", tile: 2, color: "#d6cfbf" },
    door: { color: "#7f9b8c", rough: 0.55 },
    brass: { color: "#c9a255", metal: 0.95, rough: 0.3 },
    soil: { color: "#3c2c1e", rough: 1 },
    seat: { tex: "weathered_planks", tile: 1.2, color: "#927454" },
  },
  frame: FRAMES.painter,
  sky: { name: "symmetrical_garden_02", rotation: 0.2 },
  sun: { from: [0.6, 0.95, 0.35], color: "#fff1d0", intensity: 3.4, shafts: 0.03 },
  bounce: { ceiling: "#dfeefa", walls: "#edeade", floor: "#cfc3ac", strength: 0.52 },
  wash: { color: "#fff6e2", strength: 0.22 },
  build(k, r) {
    const ends = [-r.halfL + r.margin / 2, r.halfL - r.margin / 2];
    k.sides((lx, _n, len) => {
      const w = ends.map((z): Opening => ({ kind: "round", x: lx(z), y: 0.5, w: 1.3, h: 2.75 }));
      k.wallPanel("wall", len, 0, WALL, w, 0.35);
      w.forEach((o) => {
        k.daylight(o);
        glazing(k, "iron", o, 3, 4);
        k.surround("iron", o, 0.08, 0.05);
      });
      k.moulding("stone", PROFILE.skirting, len, 0);
      k.moulding("iron", PROFILE.cornice, len, WALL - 0.3);
      r.bayEdges.forEach((z) => k.cylinder("iron", 0.055, 0.065, WALL, lx(z), WALL / 2, 0.09, 14));
    });
    // glazed barrel roof
    const arc = (t: number): [number, number] => {
      const a = t * Math.PI;
      return [Math.cos(a) * r.halfW, WALL + Math.sin(a) * RISE];
    };
    const arch = (z: number, rad: number) =>
      k.tube("iron", Array.from({ length: 25 }, (_, i) => new THREE.Vector3(...arc(i / 24), z)), rad, 6, 32);
    const step = r.bay / 4;
    const n = Math.round(r.length / step);
    for (let i = 0; i <= n; i++) arch(-r.halfL + (i / n) * r.length, 0.022);
    for (const z of r.bayEdges) arch(z, 0.06);
    for (let i = 0; i <= 12; i++) {
      const [x, y] = arc(i / 12);
      k.bar("iron", [x, y, -r.halfL], [x, y, r.halfL], i % 6 ? 0.035 : 0.08);
    }
    // tie rods with scrolls
    for (const z of r.bayEdges) {
      k.bar("iron", [-r.halfW, WALL, z], [r.halfW, WALL, z], 0.03);
      k.bar("iron", [0, WALL, z], [0, WALL + RISE, z], 0.024);
      for (const s of [-1, 1]) {
        k.add("iron", new THREE.TorusGeometry(0.27, 0.018, 6, 28), new THREE.Matrix4().makeTranslation(s * (r.halfW - 0.42), WALL + 0.32, z));
        k.add("iron", new THREE.TorusGeometry(0.15, 0.014, 6, 22), new THREE.Matrix4().makeTranslation(s * (r.halfW - 0.86), WALL + 0.18, z));
      }
    }
    // glazed fanlights at both ends
    const fan = (z: number) => {
      for (let i = 1; i < 10; i++) {
        const [x, y] = arc(i / 10);
        k.bar("iron", [0, WALL, z], [x, y, z], 0.035);
      }
      for (const f of [0.4, 0.72])
        k.tube("iron", Array.from({ length: 21 }, (_, i) => new THREE.Vector3(arc(i / 20)[0] * f, WALL + (arc(i / 20)[1] - WALL) * f, z)), 0.018);
    };
    fan(-r.halfL);
    fan(r.halfL);
    k.wall("back", (len) => {
      k.wallPanel("wall", len, 0, WALL, [], 0.35);
      k.moulding("stone", PROFILE.skirting, len, 0);
      k.moulding("iron", PROFILE.cornice, len, WALL - 0.3);
    });
    entranceWall(k, { wall: "wall", trim: "iron", door: "door", knob: "brass", top: WALL });
    k.wall("front", (len) => k.moulding("iron", PROFILE.cornice, len, WALL - 0.3));
    // long planter down the middle
    k.contact(0.95, 3.1, 0, 0);
    k.box("stone", 0.95, 0.42, 3.1, 0, 0.21, 0);
    k.box("soil", 0.8, 0.02, 2.95, 0, 0.425, 0);
    for (const t of [-0.3, 0.3]) bench(k, "seat", "iron", 0, t * r.length, 1.8);
  },
  props: (r) => [
    ...[-1.05, -0.35, 0.35, 1.05].map((z, i) => ({ model: i % 2 ? "potted_plant_02" : "potted_plant_01", x: i % 2 ? 0.08 : -0.08, z, y: 0.3, height: i % 2 ? 0.85 : 1.35, rotationY: i * 1.9 })),
    ...[-1, 1].flatMap((sx) => [
      { model: "potted_plant_01", x: sx * (r.halfW - 0.5), z: -r.halfL + 0.55, height: 1.6, rotationY: sx },
      { model: "potted_plant_02", x: sx * (r.halfW - 0.5), z: -r.halfL + 1.45, height: 0.8, rotationY: sx * 2 },
      { model: "potted_plant_01", x: sx * (r.halfW - 0.5), z: r.halfL - 0.5, height: 1.75, rotationY: sx * 3 },
    ]),
    ...r.empty.map((e) => ({ model: "painted_wooden_sofa", x: e.side * (r.halfW - 0.55), z: e.z, rotationY: (-e.side * Math.PI) / 2 })),
  ],
  colliders: (r) => [
    { kind: "box", x: 0, z: 0, hx: 0.5, hz: 1.6 },
    ...[-0.3, 0.3].map((t) => ({ kind: "box" as const, x: 0, z: t * r.length, hx: 0.26, hz: 0.9 })),
  ],
};
export default impressionism;
