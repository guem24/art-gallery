import * as THREE from "three";
import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { PROFILE, bench, cofferedCeiling, entranceWall, glazing, pilaster, plinth } from "../engine/parts";
import type { Epoch } from "../engine/types";

const ORDER = 4.25;
const TOP = 6.6;

/** A Florentine palazzo hall: grey pietra serena arches on warm plaster. */
const renaissance: Epoch = {
  room: { width: 10.4, height: TOP, bay: 4.3, margin: 0.55, hang: 1.85, maxW: 2.45, maxH: 1.95 },
  floor: { tex: "floor_tiles_06", tile: 3.4, color: "#a4957f", polish: 0.4, rough: 0.5, relief: 0.4 },
  materials: {
    wall: { tex: "painted_plaster_wall", tile: 3, color: "#e6d3b1", rough: 0.95 },
    serena: { tex: "plastered_wall_04", tile: 1.6, color: "#8b8b85", rough: 0.85 },
    ceiling: { tex: "dark_wooden_planks", tile: 2, color: "#5d4029" },
    beam: { tex: "dark_wooden_planks", tile: 1.3, color: "#6d4b2e" },
    gilt: { color: "#cda863", metal: 0.95, rough: 0.35 },
    door: { tex: "wooden_panels", tile: 2.4, color: "#6b4329", relief: 0.3 },
    glazing: { color: "#3c342a", rough: 0.6 },
    velvet: { tex: "quatrefoil_jacquard_fabric", tile: 0.5, color: "#8c2f28" },
  },
  frame: FRAMES.classical,
  sky: { name: "ludwikowice_farmland", rotation: 0.6 },
  sun: { from: [0.72, 0.78, 0.22], color: "#ffd9a0", intensity: 5.2, shafts: 0.055 },
  bounce: { ceiling: "#8a6a48", walls: "#e0c69c", floor: "#a08a70", strength: 0.85 },
  wash: { color: "#ffe0ae", strength: 0.85 },
  lamps: (r) => [-0.25, 0.25].map((t) => ({ position: [0, 4.6, t * r.length], color: "#ffd9a0", intensity: 22, distance: 18 })),
  build(k, r) {
    const spring = ORDER + 0.02;
    const span = r.bay - 0.72;
    const lunette = (x: number): Opening => ({ kind: "round", x, y: spring + 0.12, w: 2.3, h: 1.15 });
    const arch = (x: number, w: number): Opening => ({ kind: "round", x, y: spring, w, h: w / 2 });
    k.sides((lx, _name, len) => {
      const windows = r.bayCentres.map((z) => lunette(lx(z)));
      k.wallPanel("wall", len, 0, TOP + 0.5, windows);
      windows.forEach((w) => {
        k.daylight(w);
        k.surround("serena", w, 0.09, 0.05);
        glazing(k, "glazing", w, 4, 0);
        k.surround("serena", arch(w.x, span), 0.26, 0.1, true);
      });
      r.bayEdges.forEach((z) => pilaster(k, "serena", lx(z), ORDER + 0.05, 0.52, 0.11));
      k.moulding("serena", PROFILE.cornice, len, TOP - 0.34);
      k.moulding("serena", PROFILE.skirting, len, 0);
    });
    k.wall("back", (len) => {
      const oculus: Opening = { kind: "circle", x: 0, y: 5.15, w: 1.25, h: 1.25 };
      k.wallPanel("wall", len, 0, TOP + 0.5, [oculus]);
      k.surround("serena", oculus, 0.15, 0.08);
      for (const x of [-len / 2 + 0.26, -len / 6, len / 6, len / 2 - 0.26]) pilaster(k, "serena", x, ORDER + 0.05, 0.42, 0.1);
      k.moulding("serena", PROFILE.string, len, ORDER + 0.05);
      k.moulding("serena", PROFILE.cornice, len, TOP - 0.34);
      k.moulding("serena", PROFILE.skirting, len, 0);
    });
    entranceWall(k, { wall: "wall", trim: "serena", door: "door", knob: "gilt", top: TOP + 0.5, windows: [{ kind: "round", x: 0, y: 3.7, w: 2.6, h: 1.9 }] });
    k.wall("front", (len) => {
      glazing(k, "glazing", { kind: "round", x: 0, y: 3.7, w: 2.6, h: 1.9 }, 4, 1);
      k.surround("serena", { kind: "round", x: 0, y: 3.7, w: 2.6, h: 1.9 }, 0.14, 0.07);
      k.moulding("serena", PROFILE.cornice, len, TOP - 0.34);
    });
    const c = cofferedCeiling(k, "ceiling", "beam", TOP - 0.05, 1.45, 0.34, 0.2);
    for (let i = 0; i < c.nx; i++)
      for (let j = 0; j < c.nz; j++)
        k.add("gilt", new THREE.TorusGeometry(0.17, 0.05, 6, 8), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-r.halfW + (i + 0.5) * c.cellX, TOP + 0.28, -r.halfL + (j + 0.5) * c.cellZ));
    for (const t of [-0.24, 0.24]) bench(k, "velvet", "door", 0, t * r.length, 2.2);
    plinth(k, "serena", 0, 0, 1.12, 0.52);
    for (const e of r.empty) plinth(k, "serena", e.side * (r.halfW - 0.6), e.z, 1.12, 0.46);
  },
  props: (r) => [
    { model: "marble_bust_01", x: 0, z: 0, y: 1.12, height: 0.72 },
    ...r.empty.map((e) => ({ model: "marble_bust_01", x: e.side * (r.halfW - 0.6), z: e.z, y: 1.12, height: 0.62, rotationY: (-e.side * Math.PI) / 2 })),
    { model: "gallinera_chair", x: -r.halfW + 0.7, z: r.halfL - 0.8, rotationY: Math.PI * 0.8 },
    { model: "gallinera_chair", x: r.halfW - 0.7, z: r.halfL - 0.8, rotationY: -Math.PI * 0.8 },
  ],
  colliders: (r) => [
    { kind: "circle", x: 0, z: 0, r: 0.42 },
    ...[-0.24, 0.24].map((t) => ({ kind: "box" as const, x: 0, z: t * r.length, hx: 0.26, hz: 1.1 })),
  ],
};
export default renaissance;
