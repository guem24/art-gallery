import * as THREE from "three";
import { FRAMES } from "../engine/frames";
import { halftone } from "../engine/paint";
import { entranceWall } from "../engine/parts";
import type { Epoch } from "../engine/types";

const TOP = 4.8;
const COLOURS = ["pink", "yellow", "cyan"] as const;

/** A white cube that could not keep a straight face. */
const popArt: Epoch = {
  room: { width: 11.2, height: TOP, bay: 4.2, margin: 1, hang: 1.75, maxW: 2.6, maxH: 1.85 },
  floor: { tex: "concrete_floor_worn_001", tile: 4, color: "#77777b", polish: 0.34, rough: 0.5, relief: 0.15 },
  materials: {
    wall: { tex: "plastered_wall_04", tile: 3, color: "#dcdbd9", relief: 0.25 },
    pink: { color: "#ff3d8b", rough: 0.35 },
    yellow: { color: "#ffd21f", rough: 0.35 },
    cyan: { color: "#12a9e8", rough: 0.35 },
    black: { color: "#141416", rough: 0.4 },
    dots: { paint: halftone("#ff3d8b", "#fdf6e4"), rough: 0.7 },
    neonPink: { color: "#ff5fa2", glow: "#ff2f86", glowStrength: 4, halo: { size: 0.5, strength: 0.13 } },
    neonCyan: { color: "#4fd2ff", glow: "#18b8ff", glowStrength: 4, halo: { size: 0.5, strength: 0.13 } },
    panel: { color: "#ffffff", glow: "#ffffff", glowStrength: 1.6 },
    chrome: { color: "#e6e8ea", metal: 1, rough: 0.12 },
  },
  frame: FRAMES.white,
  sky: { name: "kloofendal_48d_partly_cloudy_puresky" },
  bounce: { ceiling: "#ffffff", walls: "#f3eeee", floor: "#cfccd2", strength: 0.6 },
  wash: { color: "#ffffff", strength: 0.16 },
  lamps: (r) => [
    { position: [0, 4, -r.length * 0.27], color: "#ffffff", intensity: 18, distance: 16 },
    { position: [0, 4, r.length * 0.27], color: "#ffffff", intensity: 18, distance: 16 },
  ],
  build(k, r) {
    k.sides((lx, name, len) => {
      k.wallPanel("wall", len, 0, TOP + 0.3);
      // one supergraphic stripe runs up every pier
      r.bayEdges.slice(1, -1).forEach((z, i) => {
        const c = COLOURS[(i + (name === "left" ? 0 : 1)) % 3];
        k.box(c, 0.34, TOP, 0.012, lx(z), TOP / 2, 0.006);
        k.box("black", 0.05, TOP, 0.014, lx(z) + 0.24, TOP / 2, 0.007);
      });
      k.box("black", len, 0.09, 0.02, 0, 0.045, 0.01);
      const neon = name === "left" ? "neonPink" : "neonCyan";
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= Math.round(len * 6); i++) {
        const x = -len / 2 + 0.3 + (i / Math.round(len * 6)) * (len - 0.6);
        pts.push(new THREE.Vector3(x, 3.75 + Math.sin(x * 1.5) * 0.2, 0.09));
      }
      k.tube(neon, pts, 0.022, 8, pts.length * 2);
    });
    k.wall("back", (len) => {
      k.wallPanel("wall", len, 0, TOP + 0.3);
      k.add("dots", new THREE.PlaneGeometry(len, 1.5), new THREE.Matrix4().makeTranslation(0, TOP - 0.72, 0.008), "own");
      k.box("black", len, 0.06, 0.02, 0, TOP - 1.48, 0.01);
      k.box("black", len, 0.09, 0.02, 0, 0.045, 0.01);
    });
    entranceWall(k, { wall: "wall", trim: "black", door: "yellow", knob: "chrome", top: TOP + 0.3 });
    // luminous ceiling grid
    k.box("wall", r.width + 1, 0.1, r.length + 1, 0, TOP + 0.25, 0);
    for (const z of r.bayCentres)
      for (const x of [-r.width / 3.4, 0, r.width / 3.4]) {
        k.box("black", 2.32, 0.07, 1.42, x, TOP + 0.17, z);
        k.box("panel", 2.24, 0.02, 1.34, x, TOP + 0.13, z);
      }
    // seats: three sweets in a row
    COLOURS.forEach((c, i) => {
      const z = (i - 1) * 1.15;
      k.contact(0.95, 0.95, 0, z);
      k.lathe(c, [[0, 0], [0.42, 0], [0.48, 0.05], [0.5, 0.2], [0.48, 0.37], [0.42, 0.43], [0.2, 0.455], [0, 0.46]], 0, 0, z, 40);
    });
  },
  props: (r) => r.empty.map((e) => ({ model: "modern_arm_chair_01", x: e.side * (r.halfW - 0.7), z: e.z, rotationY: (-e.side * Math.PI) / 2 })),
  colliders: () => [{ kind: "box", x: 0, z: 0, hx: 0.45, hz: 1.6 }],
};
export default popArt;
