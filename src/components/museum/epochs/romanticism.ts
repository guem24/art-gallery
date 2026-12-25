import { FRAMES } from "../engine/frames";
import { PROFILE, entranceWall } from "../engine/parts";
import type { Epoch } from "../engine/types";

const WALL = 5;
const TOP = 6.3;
const DADO = 0.95;

/** A nineteenth-century picture gallery at sunset: green damask, burning sky. */
const romanticism: Epoch = {
  room: { width: 10.6, height: TOP, bay: 4.3, margin: 0.8, hang: 2.0, maxW: 2.75, maxH: 1.85 },
  floor: { tex: "plank_flooring_04", tile: 2.6, color: "#61361f", polish: 0.36, rough: 0.6 },
  materials: {
    damask: { tex: "quatrefoil_jacquard_fabric", tile: 1.15, color: "#2c5240", relief: 0.7, rough: 0.85 },
    wood: { tex: "wooden_panels", tile: 1.9, color: "#4c2c1b" },
    dark: { tex: "dark_wooden_planks", tile: 1.8, color: "#402517", relief: 0.4 },
    gilt: { color: "#b59258", metal: 0.95, rough: 0.36 },
    cove: { tex: "painted_plaster_wall", tile: 3, color: "#a88a6c", relief: 0.3, doubleSided: true },
    iron: { color: "#241c17", metal: 0.7, rough: 0.5 },
  },
  frame: FRAMES.salon,
  sky: { name: "the_sky_is_on_fire", rotation: 2.2 },
  sun: { from: [0.62, 0.8, -0.2], color: "#ff9a5c", intensity: 3.4, shafts: 0.05 },
  bounce: { ceiling: "#d98a63", walls: "#39503f", floor: "#5a3526", strength: 0.75 },
  wash: { color: "#ffcf96", strength: 1.7 },
  lamps: (r) => [-0.26, 0.26].map((t) => ({ position: [0, 3.4, t * r.length], color: "#ffd2a4", intensity: 22, distance: 16, halo: 1.2 })),
  build(k, r) {
    const dress = (len: number) => {
      k.wallPanel("damask", len, 0, WALL + 0.2);
      k.box("wood", len, DADO, 0.05, 0, DADO / 2, 0.025);
      k.moulding("dark", PROFILE.rail, len, DADO);
      k.moulding("dark", PROFILE.skirting, len, 0, 0, 0.04);
      k.moulding("gilt", PROFILE.cornice, len, WALL - 0.3);
      k.moulding("gilt", PROFILE.plain, len, WALL - 0.55);
      k.moulding("gilt", PROFILE.rail, len, 3.62);
    };
    k.sides((_lx, _n, len) => dress(len));
    k.wall("back", dress);
    entranceWall(k, { wall: "damask", trim: "dark", door: "wood", knob: "gilt", top: WALL + 0.2 });
    k.wall("front", (len) => k.moulding("gilt", PROFILE.cornice, len, WALL - 0.3));
    // cove rising to a long lantern light
    const hw = r.halfW;
    const hl = r.halfL;
    const hx = 2.3;
    const hz = hl - 2.4;
    const h = (x: number, z: number) => WALL + (TOP - WALL) * Math.sin((Math.min(1, Math.min(hw - Math.abs(x), hl - Math.abs(z)) / 2.4) * Math.PI) / 2);
    k.surface("cove", -hw, -hx, -hl, hl, 14, 60, h, true);
    k.surface("cove", hx, hw, -hl, hl, 14, 60, h, true);
    k.surface("cove", -hx, hx, -hl, -hz, 24, 14, h, true);
    k.surface("cove", -hx, hx, hz, hl, 24, 14, h, true);
    for (const s of [-1, 1]) {
      k.box("gilt", 0.2, 0.18, hz * 2 + 0.4, s * hx, TOP, 0);
      k.box("gilt", hx * 2 + 0.4, 0.18, 0.2, 0, TOP, s * hz);
      k.box("dark", 0.08, 0.7, hz * 2, s * (hx + 0.06), TOP + 0.35, 0);
      k.box("dark", hx * 2, 0.7, 0.08, 0, TOP + 0.35, s * (hz + 0.06));
    }
    const n = Math.round((hz * 2) / 1.15);
    for (let i = 0; i <= n; i++) {
      const z = -hz + (i / n) * hz * 2;
      for (const s of [-1, 1]) k.bar("iron", [s * hx, TOP + 0.7, z], [0, TOP + 1.55, z], 0.05, 0.07);
    }
    k.bar("iron", [0, TOP + 1.55, -hz], [0, TOP + 1.55, hz], 0.09);
    for (const s of [-1, 1]) k.bar("iron", [s * hx * 0.5, TOP + 1.12, -hz], [s * hx * 0.5, TOP + 1.12, hz], 0.045);
    for (const t of [-0.26, 0.26]) k.bar("iron", [0, TOP + 1.5, t * r.length], [0, 4.3, t * r.length], 0.022);
  },
  props: (r) => [
    ...[-0.26, 0.26].map((t) => ({ model: "lantern_chandelier_01", x: 0, y: 4.35, z: t * r.length, height: 1.35, hanging: true })),
    { model: "sofa_02", x: 0, z: 0.5 },
    { model: "sofa_02", x: 0, z: -0.5, rotationY: Math.PI },
    { model: "potted_plant_01", x: -1.45, z: 0, height: 1.45 },
    { model: "potted_plant_01", x: 1.45, z: 0, height: 1.45, rotationY: 2 },
    ...r.empty.flatMap((e) => [
      { model: "ClassicConsole_01", x: e.side * (r.halfW - 0.34), z: e.z, rotationY: (-e.side * Math.PI) / 2 },
      { model: "lion_head", x: e.side * (r.halfW - 0.34), z: e.z, y: 0.82, height: 0.55, rotationY: (-e.side * Math.PI) / 2 },
    ]),
  ],
  colliders: () => [{ kind: "box", x: 0, z: 0, hx: 1.6, hz: 0.95 }],
  haze: { color: "#2a1510", near: 16, far: 80 },
};
export default romanticism;
