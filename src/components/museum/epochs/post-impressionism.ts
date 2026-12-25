import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { PROFILE, beamCeiling, entranceWall, glazing } from "../engine/parts";
import type { Epoch } from "../engine/types";

const TOP = 3.75;

/** The yellow house in Arles: ochre plaster, terracotta, blue shutters. */
const postImpressionism: Epoch = {
  room: { width: 9.4, height: TOP, bay: 4.1, margin: 2.3, hang: 1.72, maxW: 2.4, maxH: 1.65 },
  floor: { tex: "terracotta_floor_tiles", tile: 1.9, color: "#8f5a43", polish: 0.12, rough: 0.8 },
  materials: {
    wall: { tex: "yellow_plaster", tile: 3, color: "#d3ae5c", relief: 1.2 },
    lime: { tex: "white_plaster_02", tile: 3, color: "#efe6d0" },
    beam: { tex: "weathered_planks", tile: 1.6, color: "#6a452b" },
    blue: { tex: "weathered_planks", tile: 1.2, color: "#3f7fb3", relief: 0.8 },
    green: { tex: "weathered_planks", tile: 1.2, color: "#4c7f58", relief: 0.6 },
    iron: { color: "#2a241d", metal: 0.7, rough: 0.5 },
  },
  frame: FRAMES.oak,
  sky: { name: "dry_hay_field", rotation: 1.4 },
  sun: { from: [0.78, 0.62, 0.3], color: "#ffd88a", intensity: 5.4, shafts: 0.06 },
  bounce: { ceiling: "#c9a468", walls: "#f0cd74", floor: "#c07a56", strength: 0.72 },
  wash: { color: "#ffe8b4", strength: 0.4 },
  lamps: (r) => [-0.25, 0.25].map((t) => ({ position: [0, 3, t * r.length], color: "#ffd994", intensity: 11, distance: 14 })),
  build(k, r) {
    const ends = [-r.halfL + r.margin / 2, r.halfL - r.margin / 2];
    k.sides((lx, _n, len) => {
      const w = ends.map((z): Opening => ({ kind: "rect", x: lx(z), y: 0.85, w: 1.05, h: 1.75 }));
      k.wallPanel("wall", len, 0, TOP + 0.6, w);
      w.forEach((o) => {
        k.daylight(o);
        glazing(k, "blue", o, 2, 3, 0.045);
        k.surround("lime", o, 0.1, 0.02);
        k.box("lime", 1.35, 0.07, 0.24, o.x, 0.82, 0.08);
        // open shutters
        for (const s of [-1, 1]) {
          const x = o.x + s * (o.w / 2 + 0.29);
          k.box("blue", 0.5, 1.75, 0.035, x, 1.725, 0.05);
          for (const y of [1.15, 2.3]) k.box("blue", 0.5, 0.1, 0.03, x, y, 0.075);
        }
      });
      k.moulding("lime", PROFILE.plain, len, 0);
    });
    k.wall("back", (len) => {
      k.wallPanel("wall", len, 0, TOP + 0.6);
      k.moulding("lime", PROFILE.plain, len, 0);
    });
    entranceWall(k, { wall: "wall", trim: "lime", door: "green", knob: "iron", top: TOP + 0.6 });
    beamCeiling(k, "lime", "beam", TOP - 0.1, 1.4, 0.26);
  },
  props: (r) => [
    { model: "round_wooden_table_01", x: 0, z: 0 },
    { model: "ceramic", x: 0, z: 0 },
    ...[0.4, 2.5, 4.5].map((a) => ({ model: "painted_wooden_chair_01", x: Math.sin(a) * 1.05, z: Math.cos(a) * 1.05, rotationY: a + Math.PI, tint: "#e0b24a" })),
    ...r.empty.map((e) => ({ model: "painted_wooden_bench", x: e.side * (r.halfW - 0.4), z: e.z, rotationY: (-e.side * Math.PI) / 2 })),
    { model: "potted_plant_02", x: -r.halfW + 0.55, z: r.halfL - 0.5, height: 0.95 },
    { model: "planter_pot_clay", x: r.halfW - 0.5, z: r.halfL - 0.5, height: 0.5 },
    { model: "potted_plant_01", x: r.halfW - 0.5, z: -r.halfL + 0.5, height: 1.4 },
  ].map((p) => (p.model === "ceramic" ? { model: "antique_ceramic_vase_01", x: 0, z: 0, y: 0.76, height: 0.38 } : p)),
  colliders: () => [{ kind: "circle", x: 0, z: 0, r: 1.15 }],
};
export default postImpressionism;
