import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { PROFILE, entranceWall, glazing } from "../engine/parts";
import type { Epoch } from "../engine/types";

const WALL = 4.5;
const TOP = 5.5;

/** A Parisian salon: ivory and celadon boiserie, gilding, garden windows. */
const rococo: Epoch = {
  room: { width: 10, height: TOP, bay: 4.2, margin: 2.5, hang: 1.95, maxW: 2.4, maxH: 1.65 },
  floor: { tex: "herringbone_parquet", tile: 2.4, color: "#a67d53", polish: 0.42, rough: 0.55, relief: 0.5 },
  materials: {
    wall: { tex: "plastered_wall_04", tile: 3, color: "#dfe6da", rough: 0.75, relief: 0.35 },
    panel: { tex: "plastered_wall_04", tile: 3, color: "#b4cabd", rough: 0.75, relief: 0.35 },
    ivory: { color: "#f3ecdd", rough: 0.6 },
    gilt: { color: "#d8bd80", metal: 0.95, rough: 0.28 },
    cove: { tex: "plastered_wall_04", tile: 3, color: "#f6efe2", relief: 0.2, doubleSided: true },
  },
  frame: FRAMES.rococo,
  sky: { name: "symmetrical_garden_02", rotation: 1.2 },
  sun: { from: [0.75, 0.72, 0.3], color: "#fff0d2", intensity: 4.6, shafts: 0.045 },
  bounce: { ceiling: "#f4ead8", walls: "#cfdccf", floor: "#c39b70", strength: 0.66 },
  wash: { color: "#fff0d0", strength: 0.42 },
  lamps: (r) => [-0.25, 0.25].map((t) => ({ position: [0, 3.5, t * r.length], color: "#ffe2b0", intensity: 16, distance: 16, halo: 1.3 })),
  build(k, r) {
    const ends = [-r.halfL + r.margin / 2, r.halfL - r.margin / 2];
    const door = (x: number): Opening => ({ kind: "round", x, y: 0.12, w: 1.35, h: 3.5 });
    const boiserie = (x: number, w: number) => {
      k.box("panel", w - 0.1, 2.75, 0.012, x, 2.4, 0.006);
      k.panelFrame("gilt", x, 2.4, w, 2.85, 0.05, 0.035);
      k.panelFrame("gilt", x, 2.4, w - 0.2, 2.65, 0.018, 0.02);
      k.panelFrame("gilt", x, 0.52, w, 0.52, 0.03, 0.028);
      // shell and scrolls at the crown of every panel
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.3;
        k.bar("gilt", [x, 3.84, 0.03], [x + Math.sin(a) * 0.17, 3.84 + Math.cos(a) * 0.17, 0.05], 0.035);
      }
      for (const s of [-1, 1]) {
        k.sphere("gilt", 0.04, x + s * 0.23, 3.86, 0.035, 10);
        k.sphere("gilt", 0.03, x + s * 0.31, 3.84, 0.03, 10);
        for (const y of [1.02, 3.78]) k.sphere("gilt", 0.045, x + s * (w / 2 - 0.03), y, 0.035, 10);
      }
    };
    k.sides((lx, _n, len) => {
      const windows = ends.map((z) => door(lx(z)));
      k.wallPanel("wall", len, 0, WALL + 0.2, windows);
      windows.forEach((w) => {
        k.daylight(w);
        glazing(k, "ivory", w, 3, 5);
        k.surround("gilt", w, 0.07, 0.05);
      });
      r.bayCentres.forEach((z) => boiserie(lx(z), 3.55));
      r.bayEdges.forEach((z) => {
        k.panelFrame("gilt", lx(z), 2.4, 0.34, 2.85, 0.022, 0.025);
      });
      k.moulding("ivory", PROFILE.rail, len, 0.86);
      k.moulding("ivory", PROFILE.skirting, len, 0);
      k.moulding("gilt", PROFILE.cornice, len, WALL - 0.3);
    });
    k.wall("back", (len) => {
      k.wallPanel("wall", len, 0, WALL + 0.2);
      for (const x of [-len / 3, 0, len / 3]) boiserie(x, len / 3 - 0.35);
      k.moulding("ivory", PROFILE.rail, len, 0.86);
      k.moulding("ivory", PROFILE.skirting, len, 0);
      k.moulding("gilt", PROFILE.cornice, len, WALL - 0.3);
    });
    entranceWall(k, { wall: "wall", trim: "gilt", door: "ivory", knob: "gilt", top: WALL + 0.2 });
    k.wall("front", (len) => k.moulding("gilt", PROFILE.cornice, len, WALL - 0.3));
    // coved ceiling opening onto the sky
    const lift = (d: number) => WALL + (TOP - WALL) * Math.sin((Math.min(1, d / 1.5) * Math.PI) / 2);
    const hw = r.halfW;
    const hl = r.halfL;
    const hx = hw - 2.6;
    const hz = hl - 2.8;
    const h = (x: number, z: number) => lift(Math.min(hw - Math.abs(x), hl - Math.abs(z)));
    k.surface("cove", -hw, -hx, -hl, hl, 14, 60, h, true);
    k.surface("cove", hx, hw, -hl, hl, 14, 60, h, true);
    k.surface("cove", -hx, hx, -hl, -hz, 30, 14, h, true);
    k.surface("cove", -hx, hx, hz, hl, 30, 14, h, true);
    for (const s of [-1, 1]) {
      k.box("gilt", 0.16, 0.14, hz * 2 + 0.3, s * hx, TOP, 0);
      k.box("gilt", hx * 2 + 0.3, 0.14, 0.16, 0, TOP, s * hz);
      k.box("ivory", 0.05, 0.6, hz * 2, s * (hx + 0.05), TOP + 0.3, 0);
      k.box("ivory", hx * 2, 0.6, 0.05, 0, TOP + 0.3, s * (hz + 0.05));
    }
    const n = Math.max(3, Math.round((hz * 2) / 1.6));
    for (let i = 1; i < n; i++) k.box("ivory", hx * 2, 0.07, 0.05, 0, TOP + 0.5, -hz + (i / n) * hz * 2);
    for (const x of [-hx / 3, hx / 3]) k.box("ivory", 0.05, 0.07, hz * 2, x, TOP + 0.5, 0);
    for (const t of [-0.25, 0.25]) k.bar("gilt", [0, TOP + 0.52, t * r.length], [0, 4.6, t * r.length], 0.02);
  },
  props: (r) => {
    const wall = r.halfW - 0.3;
    return [
      ...[-0.25, 0.25].map((t) => ({ model: "Chandelier_03", x: 0, y: 4.7, z: t * r.length, height: 1.75, hanging: true })),
      { model: "Sofa_01", x: 0, z: 0.55 },
      { model: "Sofa_01", x: 0, z: -0.55, rotationY: Math.PI },
      ...r.empty.flatMap((e) => [
        { model: "ClassicConsole_01", x: e.side * wall, z: e.z, rotationY: (-e.side * Math.PI) / 2, tint: "#e9c98a" },
        { model: "ornate_mirror_01", x: e.side * (r.halfW - 0.08), z: e.z, y: 1.15, height: 1.9, rotationY: (-e.side * Math.PI) / 2 },
        { model: "antique_ceramic_vase_01", x: e.side * wall, z: e.z + 0.4, y: 0.82, height: 0.42 },
      ]),
      { model: "ArmChair_01", x: -r.halfW + 0.9, z: r.halfL - 0.8, rotationY: Math.PI * 0.75 },
      { model: "ArmChair_01", x: r.halfW - 0.9, z: r.halfL - 0.8, rotationY: -Math.PI * 0.75 },
    ];
  },
  colliders: () => [{ kind: "box", x: 0, z: 0, hx: 1.05, hz: 1 }],
};
export default rococo;
