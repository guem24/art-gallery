import * as THREE from "three";
import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { glassPool, stainedGlass } from "../engine/paint";
import { PROFILE, candleWheel, entranceWall, ribVault } from "../engine/parts";
import type { Epoch } from "../engine/types";

const SPRING = 4.5;
const RISE = 3.9;
const TOP = SPRING + RISE;

/** A stone nave: rib vaults, clustered shafts and stained glass. */
const gothic: Epoch = {
  room: { width: 9.6, height: TOP, bay: 4.3, margin: 0.4, hang: 1.72, maxW: 2.3, maxH: 1.85 },
  floor: { tex: "floor_tiles_02", tile: 3.2, color: "#8b8171", polish: 0.28, rough: 0.8 },
  materials: {
    wall: { tex: "white_sandstone_blocks_02", tile: 3, color: "#cfc2ac" },
    vault: { tex: "white_sandstone_blocks_02", tile: 2.6, color: "#b9ad99", relief: 0.6, doubleSided: true },
    stone: { tex: "plastered_wall_04", tile: 2, color: "#b3a58d", rough: 0.9 },
    door: { tex: "weathered_planks", tile: 1.6, color: "#5f432c" },
    iron: { color: "#17130f", metal: 0.85, rough: 0.5 },
    wax: { color: "#eadfc4", rough: 0.6 },
    flame: { color: "#ffb65a", glow: "#ffa040", glowStrength: 5, halo: { size: 0.55, strength: 0.5 } },
    glassA: { paint: stainedGlass(3), color: "#000000", glow: "#ffffff", glowStrength: 2.1, rough: 0.4 },
    glassB: { paint: stainedGlass(11), color: "#000000", glow: "#ffffff", glowStrength: 2.1, rough: 0.4 },
    pool: { paint: glassPool, blend: "add", opacity: 0.32 },
  },
  frame: FRAMES.gothic,
  sky: { name: "kloofendal_48d_partly_cloudy_puresky" },
  sun: { from: [0.62, 0.95, 0.12], color: "#ffd9a6", intensity: 0, shafts: 0.05 },
  bounce: { ceiling: "#3d3a44", walls: "#7d6d57", floor: "#4d4234", strength: 0.6 },
  wash: { color: "#ffd7a6", strength: 1.6 },
  lamps: (r) =>
    [-0.27, 0.27].map((t) => ({ position: [0, 4.3, t * r.length], color: "#ffc994", intensity: 30, distance: 20, flicker: true })),
  build(k, r) {
    const lancet = (x: number): Opening => ({ kind: "pointed", x, y: 4.1, w: 1.25, h: 3.35 });
    k.sides((lx, name, len) => {
      const windows = r.bayCentres.map((z) => lancet(lx(z)));
      k.wallPanel("wall", len, 0, TOP + 0.3, windows);
      windows.forEach((w, i) => {
        k.daylight(w);
        k.surround("stone", w, 0.12, 0.08);
        k.add(i % 2 ? "glassA" : "glassB", new THREE.PlaneGeometry(1.35, 3.45), new THREE.Matrix4().makeTranslation(w.x, w.y + 1.68, -0.26), "own");
        k.box("stone", 0.07, 3.3, 0.1, w.x, w.y + 1.65, -0.22);
      });
      k.moulding("stone", PROFILE.string, len, 3.55);
      k.moulding("stone", PROFILE.skirting, len, 0);
      // clustered shafts carry the ribs
      for (const z of r.bayEdges) {
        const x = lx(z);
        k.box("stone", 0.66, 0.28, 0.42, x, 0.14, 0.15);
        for (const [dx, dz, rad] of [[0, 0.22, 0.12], [-0.19, 0.1, 0.085], [0.19, 0.1, 0.085]]) {
          k.cylinder("stone", rad, rad, SPRING - 0.6, x + dx, 0.28 + (SPRING - 0.6) / 2, dz, 16);
          k.lathe("stone", [[rad, 0], [rad * 1.15, 0.05], [rad * 1.05, 0.1], [rad * 1.7, 0.3], [0, 0.3]], x + dx, SPRING - 0.32, dz, 16);
        }
        k.box("stone", 0.72, 0.1, 0.46, x, SPRING + 0.02, 0.16);
      }
      if (name === "right")
        for (const z of r.bayCentres)
          k.add("pool", new THREE.PlaneGeometry(1.5, 3.2), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI / 2 - 0.12, "YXZ")).setPosition(lx(z), 0.012, 4.2), "own");
    });
    // rose window over the hero wall
    k.wall("back", (len) => {
      const rose: Opening = { kind: "circle", x: 0, y: 5.9, w: 2.9, h: 2.9 };
      k.wallPanel("wall", len, 0, TOP + 0.3, [rose]);
      k.surround("stone", rose, 0.2, 0.12);
      k.add("glassA", new THREE.CircleGeometry(1.5, 48), new THREE.Matrix4().makeTranslation(0, 5.9, -0.3), "own");
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        k.bar("stone", [Math.cos(a) * 0.42, 5.9 + Math.sin(a) * 0.42, -0.2], [Math.cos(a) * 1.46, 5.9 + Math.sin(a) * 1.46, -0.2], 0.07);
        k.add("stone", new THREE.TorusGeometry(0.29, 0.03, 6, 20), new THREE.Matrix4().makeTranslation(Math.cos(a + 0.26) * 1.12, 5.9 + Math.sin(a + 0.26) * 1.12, -0.2));
      }
      k.add("stone", new THREE.TorusGeometry(0.42, 0.05, 8, 32), new THREE.Matrix4().makeTranslation(0, 5.9, -0.2));
      k.moulding("stone", PROFILE.string, len, 3.55);
      k.moulding("stone", PROFILE.skirting, len, 0);
    });
    entranceWall(k, { wall: "wall", trim: "stone", door: "door", knob: "iron", top: TOP + 0.3, kind: "pointed" });
    ribVault(k, "vault", "stone", SPRING, RISE);
    k.box("wall", r.width + 2, 0.2, r.length + 2, 0, TOP + 0.5, 0);
    for (const t of [-0.27, 0.27]) candleWheel(k, "iron", "wax", "flame", t * r.length, 4.15, TOP, 0.85, 12);
  },
  props: (r) => [
    ...r.empty.map((e) => ({ model: "GothicCabinet_01", x: e.side * (r.halfW - 0.45), z: e.z, rotationY: (-e.side * Math.PI) / 2 })),
    { model: "WoodenChair_01", x: -r.halfW + 0.65, z: r.halfL - 0.75, rotationY: Math.PI * 0.75 },
    { model: "WoodenChair_01", x: r.halfW - 0.65, z: r.halfL - 0.75, rotationY: -Math.PI * 0.75 },
  ],
  haze: { color: "#1b1613", near: 14, far: 70 },
};
export default gothic;
