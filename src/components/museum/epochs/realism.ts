import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { PROFILE, entranceWall, glazing } from "../engine/parts";
import type { Epoch } from "../engine/types";

const WALL = 3.7;
const RIDGE = 6.7;

/** A painter's barn: limewashed walls, oak trusses, grey north light. */
const realism: Epoch = {
  room: { width: 9.8, height: WALL, bay: 4.1, margin: 1.7, hang: 1.72, maxW: 2.5, maxH: 1.7 },
  floor: { tex: "old_planks_02", tile: 2.6, color: "#87694a", polish: 0, rough: 1 },
  materials: {
    wall: { tex: "white_plaster_02", tile: 3.4, color: "#e0d5bf" },
    oak: { tex: "weathered_planks", tile: 1.7, color: "#6e4c2f" },
    boards: { tex: "old_planks_02", tile: 2.4, color: "#7b5f42", doubleSided: true },
    iron: { color: "#231f1b", metal: 0.8, rough: 0.55 },
    canvas: { color: "#cdbf9f", rough: 1 },
  },
  frame: FRAMES.oak,
  sky: { name: "lythwood_field", rotation: 0.4 },
  sun: { from: [0.66, 0.92, 0.15], color: "#fff3df", intensity: 3.6, shafts: 0.07 },
  bounce: { ceiling: "#94826a", walls: "#d2c4a8", floor: "#8f7a60", strength: 0.85 },
  wash: { color: "#fff0d6", strength: 0.55 },
  lamps: (r) => [{ position: [0, 3.4, 0], color: "#ffe3b8", intensity: 14, distance: r.length }],
  build(k, r) {
    const ends = [-r.halfL + r.margin / 2 + 0.05, r.halfL - r.margin / 2 - 0.05];
    k.sides((lx, _n, len) => {
      const w = ends.map((z): Opening => ({ kind: "rect", x: lx(z), y: 1, w: 1.1, h: 1.55 }));
      k.wallPanel("wall", len, 0, WALL + 0.1, w);
      w.forEach((o) => {
        k.daylight(o);
        glazing(k, "oak", o, 2, 3, 0.045);
        k.surround("oak", o, 0.13, 0.05);
        k.box("oak", 1.5, 0.06, 0.24, o.x, 0.97, 0.1);
      });
      k.moulding("oak", PROFILE.plain, len, 0);
      k.box("oak", len, 0.2, 0.22, 0, WALL - 0.05, 0.08);
      r.bayEdges.forEach((z) => k.box("oak", 0.2, WALL, 0.14, lx(z), WALL / 2, 0.05));
    });
    const gable = [[-r.halfW, 0], [r.halfW, 0], [r.halfW, WALL], [0, RIDGE], [-r.halfW, WALL]] as [number, number][];
    k.wall("back", (len) => {
      k.slab("wall", gable, -0.4, 0);
      k.moulding("oak", PROFILE.plain, len, 0);
    });
    entranceWall(k, { wall: "wall", trim: "oak", door: "oak", knob: "iron", top: WALL });
    k.wall("front", () => k.slab("wall", [[-r.halfW, WALL], [r.halfW, WALL], [0, RIDGE]], -0.4, 0));
    // boarded roof; the sunny slope has a big studio skylight per bay
    const at = (t: number) => ({ x: r.halfW * (1 - t), y: WALL + (RIDGE - WALL) * t });
    const strip = (s: number, t0: number, t1: number, z0: number, z1: number) => {
      const a = at(t0);
      const b = at(t1);
      k.surface("boards", s > 0 ? b.x : -a.x, s > 0 ? a.x : -b.x, z0, z1, 1, 1, (x) => WALL + (RIDGE - WALL) * (1 - Math.abs(x) / r.halfW) + 0.12, true);
    };
    strip(-1, -0.08, 1, -r.halfL - 0.3, r.halfL + 0.3);
    strip(1, -0.08, 0.26, -r.halfL - 0.3, r.halfL + 0.3);
    strip(1, 0.76, 1, -r.halfL - 0.3, r.halfL + 0.3);
    const holes = r.bayCentres.map((z) => [z - 1.35, z + 1.35]);
    const solid = [-r.halfL - 0.3, ...holes.flat(), r.halfL + 0.3];
    for (let i = 0; i < solid.length; i += 2) strip(1, 0.26, 0.76, solid[i], solid[i + 1]);
    for (const [z0, z1] of holes) {
      const a = at(0.26);
      const b = at(0.76);
      for (let i = 0; i <= 4; i++) {
        const z = z0 + ((z1 - z0) * i) / 4;
        k.bar("iron", [a.x, a.y + 0.14, z], [b.x, b.y + 0.14, z], i % 4 ? 0.035 : 0.08);
      }
      for (const t of [0.26, 0.51, 0.76]) k.bar("iron", [at(t).x, at(t).y + 0.14, z0], [at(t).x, at(t).y + 0.14, z1], t === 0.51 ? 0.035 : 0.08);
    }
    // king-post trusses
    for (const z of r.bayEdges) {
      k.bar("oak", [-r.halfW, WALL, z], [r.halfW, WALL, z], 0.24, 0.28);
      k.bar("oak", [0, WALL, z], [0, RIDGE, z], 0.2);
      for (const s of [-1, 1]) {
        k.bar("oak", [s * r.halfW, WALL - 0.02, z], [0, RIDGE - 0.02, z], 0.2, 0.24);
        k.bar("oak", [0, WALL + 0.35, z], [s * r.halfW * 0.5, WALL + (RIDGE - WALL) * 0.5, z], 0.14);
        k.bar("oak", [s * r.halfW, WALL - 0.95, z], [s * (r.halfW - 0.95), WALL, z], 0.14);
      }
    }
    for (const t of [0.26, 0.76, 1]) for (const s of [-1, 1]) k.bar("oak", [s * at(t).x, at(t).y, -r.halfL], [s * at(t).x, at(t).y, r.halfL], 0.13);
    // blank canvases leaning by the entrance
    for (const [i, s] of [0.95, 0.7].entries())
      k.move(-r.halfW + 0.34 + i * 0.09, 0, r.halfL - 0.75, Math.PI / 2, () => k.box("canvas", s, s * 1.25, 0.03, i * 0.2, (s * 1.25) / 2, 0));
  },
  props: (r) => [
    { model: "easel", x: 1.25, z: -r.length * 0.22, height: 1.9, rotationY: 0.5 },
    { model: "wooden_stool_01", x: 0.6, z: -r.length * 0.22 + 0.9 },
    { model: "WoodenTable_01", x: 0, z: r.length * 0.12, rotationY: Math.PI / 2 },
    { model: "brass_vase_03", x: 0, z: r.length * 0.12 + 0.4, y: 0.78, height: 0.35 },
    ...r.empty.map((e) => ({ model: "wooden_crate_01", x: e.side * (r.halfW - 0.6), z: e.z, rotationY: (-e.side * Math.PI) / 2 })),
    { model: "barrel_stove", x: r.halfW - 0.75, z: r.halfL - 0.75 },
  ],
  colliders: (r) => [
    { kind: "circle", x: 1.25, z: -r.length * 0.22, r: 0.5 },
    { kind: "circle", x: 0.6, z: -r.length * 0.22 + 0.9, r: 0.22 },
    { kind: "box", x: 0, z: r.length * 0.12, hx: 0.5, hz: 1.2 },
  ],
};
export default realism;
