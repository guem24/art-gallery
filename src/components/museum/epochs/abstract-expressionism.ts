import * as THREE from "three";
import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { paintSplatter } from "../engine/paint";
import { PROFILE, beamCeiling, entranceWall, glazing } from "../engine/parts";
import type { Epoch } from "../engine/types";

const TOP = 4.8;

/** A downtown New York loft: brick, cast iron and a floor full of paint. */
const abstractExpressionism: Epoch = {
  room: { width: 11.4, height: TOP, bay: 4.4, margin: 2.7, hang: 1.85, maxW: 3, maxH: 2.1 },
  floor: { tex: "wood_floor_worn", tile: 2.6, color: "#8d6440", polish: 0.18, rough: 0.8 },
  materials: {
    brick: { tex: "red_brick", tile: 2.2, color: "#8d4a37" },
    white: { tex: "plastered_wall_04", tile: 3, color: "#dddad3", relief: 0.4 },
    steel: { color: "#2a2d2f", metal: 0.6, rough: 0.5 },
    iron: { color: "#e4e2dc", rough: 0.5, metal: 0.15 },
    joist: { tex: "weathered_planks", tile: 1.8, color: "#6b4a33" },
    splatter: { paint: paintSplatter, blend: "alpha", rough: 0.35 },
    cloth: { tex: "white_plaster_02", tile: 2, color: "#cfc4ae" },
  },
  frame: FRAMES.floater,
  sky: { name: "urban_street_04", rotation: 0.5 },
  sun: { from: [0.8, 0.6, 0.24], color: "#fff0d8", intensity: 4.8, shafts: 0.05 },
  bounce: { ceiling: "#a8937e", walls: "#d9cfc6", floor: "#a58a70", strength: 0.8 },
  wash: { color: "#fff6ea", strength: 0.4 },
  lamps: (r) => [-0.25, 0.25].map((t) => ({ position: [0, 3.3, t * r.length], color: "#ffeccd", intensity: 16, distance: 15, halo: 1.3 })),
  build(k, r) {
    const ends = [-r.halfL + r.margin / 2, r.halfL - r.margin / 2];
    k.sides((lx, _n, len) => {
      const w = ends.map((z): Opening => ({ kind: "rect", x: lx(z), y: 0.8, w: 1.9, h: 3.1 }));
      k.wallPanel("brick", len, 0, TOP + 0.7, w);
      w.forEach((o) => {
        k.daylight(o);
        glazing(k, "steel", o, 4, 6, 0.03);
        k.box("white", o.w + 0.3, 0.09, 0.3, o.x, o.y - 0.045, 0.02);
      });
      // plasterboard screens in front of the brick carry the pictures
      const span = r.bays * r.bay;
      k.box("white", span - 0.3, 3.3, 0.02, lx(0), 0.12 + 1.65, 0.0);
      k.box("white", span - 0.3, 0.05, 0.05, lx(0), 3.44, 0.0);
    });
    k.wall("back", (len) => {
      k.wallPanel("brick", len, 0, TOP + 0.7);
      k.box("white", len - 1, 3.3, 0.02, 0, 1.77, 0);
    });
    const loft: Opening = { kind: "rect", x: 0, y: 3.15, w: 3.2, h: 1.1 };
    entranceWall(k, { wall: "brick", trim: "steel", door: "steel", knob: "iron", top: TOP + 0.7, windows: [loft] });
    k.wall("front", (len) => {
      glazing(k, "steel", loft, 6, 2, 0.03);
    });
    beamCeiling(k, "joist", "joist", TOP + 0.05, r.bay / 2, 0.28);
    for (const s of [-1, 1]) k.box("steel", 0.18, 0.26, r.length, s * 2.7, TOP - 0.1, 0);
    for (const z of r.bayEdges)
      for (const s of [-1, 1])
        k.lathe("iron", [[0.24, 0], [0.24, 0.08], [0.15, 0.14], [0.13, 0.3], [0.1, 0.36], [0.085, TOP - 0.75], [0.12, TOP - 0.7], [0.11, TOP - 0.62], [0.24, TOP - 0.3], [0.27, TOP - 0.24], [0, TOP - 0.24]], s * 2.7, 0, z, 20);
    // sprinkler pipe, because every loft has one
    k.bar("steel", [-1.4, TOP - 0.12, -r.halfL], [-1.4, TOP - 0.12, r.halfL], 0.05);
    k.add("cloth", new THREE.PlaneGeometry(3.4, 2.9), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.12)).setPosition(0, 0.008, 0), "world");
    k.add("splatter", new THREE.PlaneGeometry(3.7, 3.7), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.014, 0), "own");
  },
  props: (r) => [
    ...[-0.25, 0.25].map((t) => ({ model: "hanging_industrial_lamp", x: 0, y: TOP + 0.05, z: t * r.length, height: 1.5, hanging: true })),
    { model: "metal_stool_01", x: 0.95, z: 0.5 },
    { model: "spray_paint_bottles", x: 0.45, z: -0.3, height: 0.2 },
    { model: "wooden_crate_01", x: -1.05, z: -0.55, rotationY: 0.5 },
    { model: "mid_century_lounge_chair", x: -r.halfW + 1, z: r.halfL - 0.9, rotationY: Math.PI * 0.75 },
    ...r.empty.map((e) => ({ model: "modern_arm_chair_01", x: e.side * (r.halfW - 0.6), z: e.z, rotationY: (-e.side * Math.PI) / 2 })),
  ],
  colliders: (r) => [
    { kind: "circle", x: 0.95, z: 0.5, r: 0.22 },
    { kind: "circle", x: -1.05, z: -0.55, r: 0.45 },
    ...r.bayEdges.flatMap((z) => [-1, 1].map((s) => ({ kind: "circle" as const, x: s * 2.7, z, r: 0.2 }))),
  ],
};
export default abstractExpressionism;
