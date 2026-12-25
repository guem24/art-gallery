import * as THREE from "three";
import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { orientalRug } from "../engine/paint";
import { PROFILE, cofferedCeiling, curtains, entranceWall, glazing, candle } from "../engine/parts";
import type { Epoch } from "../engine/types";

const TOP = 4.9;
const DADO = 1.02;

/**
 * The old library, after dark (the mood of the game Layers of Fear): walnut
 * panelling, oxblood damask, moonlight behind heavy curtains, candles.
 */
const baroque: Epoch = {
  room: { width: 10, height: TOP, bay: 4.1, margin: 2.9, hang: 2.02, maxW: 2.35, maxH: 1.6 },
  floor: { tex: "diagonal_parquet", tile: 2.2, color: "#4f3220", polish: 0.32, rough: 0.55, relief: 0.6 },
  materials: {
    damask: { tex: "quatrefoil_jacquard_fabric", tile: 0.95, color: "#5a2420", relief: 0.8, rough: 0.8 },
    walnut: { tex: "wooden_panels", tile: 2.04, color: "#4d2d1b", relief: 1.2 },
    wood: { tex: "dark_wooden_planks", tile: 1.8, color: "#452a19", relief: 0.4 },
    gilt: { color: "#a88650", metal: 0.95, rough: 0.42 },
    velvet: { tex: "quatrefoil_jacquard_fabric", tile: 0.5, color: "#4d161b", doubleSided: true },
    rug: { paint: orientalRug, rough: 1 },
    wax: { color: "#e8dcc0", rough: 0.6 },
    flame: { color: "#ffb65a", glow: "#ffa040", glowStrength: 5, halo: { size: 0.55, strength: 0.5 } },
  },
  frame: FRAMES.dutch,
  sky: { name: "qwantani_moonrise_puresky", brightness: 0.22 },
  sun: { from: [0.8, 0.62, 0.12], color: "#8fb0ff", intensity: 1.5, shafts: 0.05 },
  bounce: { ceiling: "#1c120c", walls: "#4a2018", floor: "#2c1a10", glow: "#ffc68c", glowLevel: 1.1, strength: 0.62 },
  wash: { color: "#ffd09c", strength: 2.6 },
  lamps: (r) => [
    { position: [0, 3.05, -r.length * 0.24], color: "#ffc68c", intensity: 26, distance: 15, flicker: true, halo: 1.9 },
    { position: [0, 3.05, r.length * 0.24], color: "#ffc68c", intensity: 26, distance: 15, flicker: true, halo: 1.9 },
    { position: [0.1, 1.25, 0], color: "#8dffb8", intensity: 1.6, distance: 5, flicker: true },
  ],
  build(k, r) {
    const sconce = (x: number) => {
      k.box("gilt", 0.11, 0.34, 0.03, x, 2.05, 0.02);
      k.sphere("gilt", 0.05, x, 2.24, 0.03, 10);
      k.bar("gilt", [x, 1.98, 0.03], [x, 2.0, 0.19], 0.022);
      k.lathe("gilt", [[0.012, 0], [0.05, 0.025], [0.055, 0.04], [0, 0.04]], x, 2.0, 0.19, 12);
      candle(k, "wax", "flame", x, 2.04, 0.19, 0.13);
    };
    const windowZ = r.halfL - r.margin / 2;
    const win = (x: number): Opening => ({ kind: "round", x, y: 0.75, w: 1.3, h: 3.1 });
    k.sides((lx, _name, len) => {
      const w = win(lx(windowZ));
      k.wallPanel("damask", len, 0, TOP + 0.6, [w]);
      k.daylight(w);
      glazing(k, "wood", w, 3, 5);
      k.surround("wood", w, 0.14, 0.09);
      curtains(k, "velvet", "gilt", w);
      // wainscot, interrupted by the window
      const solid = len - r.margin / 2 - 0.85;
      const cx = lx(-r.halfL) < 0 ? -len / 2 + solid / 2 : len / 2 - solid / 2;
      k.box("walnut", solid, DADO, 0.05, cx, DADO / 2, 0.025);
      k.moulding("wood", PROFILE.rail, solid, DADO, cx);
      k.moulding("wood", PROFILE.skirting, len, 0, 0, 0.04);
      k.moulding("gilt", PROFILE.cornice, len, TOP - 0.3);
      k.moulding("gilt", PROFILE.plain, len, TOP - 0.52);
      for (const z of r.bayEdges) sconce(lx(z));
    });
    k.wall("back", (len) => {
      k.wallPanel("damask", len, 0, TOP + 0.6);
      k.box("walnut", len, DADO, 0.05, 0, DADO / 2, 0.025);
      k.moulding("wood", PROFILE.rail, len, DADO);
      k.moulding("wood", PROFILE.skirting, len, 0, 0, 0.04);
      k.moulding("gilt", PROFILE.cornice, len, TOP - 0.3);
      k.moulding("gilt", PROFILE.plain, len, TOP - 0.52);
    });
    entranceWall(k, { wall: "damask", trim: "wood", door: "walnut", knob: "gilt", top: TOP + 0.6 });
    k.wall("front", (len) => {
      k.moulding("gilt", PROFILE.cornice, len, TOP - 0.3);
      k.moulding("gilt", PROFILE.plain, len, TOP - 0.52);
    });
    cofferedCeiling(k, "wood", "wood", TOP, 1.7, 0.32, 0.22);
    k.add("rug", new THREE.PlaneGeometry(3.7, 2.7), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.012, 0), "own");
  },
  props: (r) => {
    const x = r.halfW - 0.32;
    const z = -r.halfL + r.margin / 2;
    const lamps = [-0.24, 0.24].map((t) => ({ model: "Chandelier_03", x: 0, y: TOP + 0.1, z: t * r.length, height: 2.1, hanging: true }));
    return [
      { model: "rolltop_desk", x: 0, z: 0, height: 1.4, rotationY: Math.PI },
      ...lamps,
      { model: "bookcase_tall", x: -x, z, height: 2.75, rotationY: Math.PI / 2 },
      { model: "bookcase_tall", x, z, height: 2.75, rotationY: -Math.PI / 2 },
      ...r.empty.map((e) => ({ model: "bookcase_wide", x: e.side * x, z: e.z, height: 2.2, rotationY: (-e.side * Math.PI) / 2 })),
      { model: "vintage_grandfather_clock_01", x: -r.halfW + 0.4, z: r.halfL - 0.35, rotationY: Math.PI * 0.75 },
      { model: "GreenChair_01", x: r.halfW - 0.85, z: r.halfL - 0.75, rotationY: -Math.PI * 0.75 },
    ];
  },
  colliders: () => [{ kind: "box", x: 0, z: 0, hx: 0.85, hz: 0.7 }],
  haze: { color: "#0d0806", near: 9, far: 42 },
};
export default baroque;
