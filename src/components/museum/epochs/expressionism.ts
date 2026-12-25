import { FRAMES } from "../engine/frames";
import { entranceWall } from "../engine/parts";
import type { Epoch } from "../engine/types";

const TOP = 5;

/** Leaning walls and slashes of light, after the sets of Dr. Caligari. */
const expressionism: Epoch = {
  room: { width: 10, height: TOP, bay: 4.3, margin: 0.9, hang: 1.72, maxW: 2.3, maxH: 1.85 },
  floor: { tex: "dark_wooden_planks", tile: 2.6, color: "#4a3b34", polish: 0.3, rough: 0.65 },
  materials: {
    wall: { tex: "plastered_wall_04", tile: 3, color: "#3f6a78", rough: 0.95 },
    wedge: { tex: "plastered_wall_04", tile: 2.4, color: "#22313a", rough: 0.9 },
    rust: { tex: "plastered_wall_04", tile: 2.4, color: "#a8412a", rough: 0.9 },
    ceiling: { tex: "plastered_wall_04", tile: 3, color: "#26343d", doubleSided: true },
    slash: { color: "#ff6a2a", glow: "#ff5a1f", glowStrength: 1.5, halo: { size: 0.7, strength: 0.3 } },
    acid: { color: "#ffd23a", glow: "#ffc62a", glowStrength: 1.3, halo: { size: 0.7, strength: 0.24 } },
    door: { color: "#141a1f", rough: 0.45 },
    steel: { color: "#8d9499", metal: 0.95, rough: 0.35 },
    seat: { color: "#7c2a1c", rough: 0.7 },
  },
  frame: FRAMES.ebony,
  sky: { name: "kiara_1_dawn", rotation: 1.9 },
  bounce: { ceiling: "#3d2a2a", walls: "#40606c", floor: "#3b2c28", strength: 1.1 },
  wash: { color: "#ffe2b8", strength: 2.4 },
  lamps: (r) => [
    { position: [0, 4, -r.length * 0.28], color: "#ff8a4a", intensity: 26, distance: 15 },
    { position: [0, 4, r.length * 0.02], color: "#ffd9a0", intensity: 24, distance: 14 },
    { position: [0, 4, r.length * 0.32], color: "#6fb4d8", intensity: 26, distance: 15 },
  ],
  build(k, r) {
    k.sides((lx, name, len) => {
      k.wallPanel("wall", len, 0, TOP + 1.2);
      r.bayEdges.forEach((z, i) => {
        // splintered buttresses, no two leaning the same way
        const x = lx(z);
        const tilt = (i % 2 ? 1 : -1) * (name === "left" ? 1 : -1);
        const foot = 0.62 + (i % 3) * 0.1;
        k.slab(i % 3 === 1 ? "rust" : "wedge", [[x - foot / 2, 0], [x + foot / 2, 0], [x + tilt * 0.55 + 0.1, TOP + 1.1], [x + tilt * 0.55 - 0.12, TOP + 1.1]], -0.02, 0.16 + (i % 2) * 0.12);
        k.slab(i % 2 ? "acid" : "slash", [[x + tilt * 0.4, 0.5], [x + tilt * 0.43, 0.5], [x + tilt * 0.86, TOP - 0.55], [x + tilt * 0.8, TOP - 0.55]], 0, 0.02);
      });
      k.box("wedge", len, 0.1, 0.03, 0, 0.05, 0.015);
    });
    k.wall("back", (len) => {
      k.wallPanel("wall", len, 0, TOP + 1.2);
      const h = len / 2;
      k.slab("rust", [[-h, 0], [-h + 0.5, 0], [-h + 1.5, TOP + 1], [-h, TOP + 1]], 0, 0.14);
      k.slab("wedge", [[h - 0.35, 0], [h, 0], [h, TOP + 1], [h - 1.8, TOP + 1]], 0, 0.22);
      k.slab("slash", [[-0.9, 3.55], [2.4, 4.35], [2.45, 4.42], [-0.92, 3.6]], 0, 0.02);
      k.slab("acid", [[-2.6, 4.5], [-0.3, 3.95], [-0.3, 4], [-2.55, 4.58]], 0, 0.02);
    });
    entranceWall(k, { wall: "wall", trim: "wedge", door: "door", knob: "steel", top: TOP + 1.2 });
    // folded ceiling, cut open along the creases
    const xs = [-r.halfW - 0.1, -2.2, 0.7, r.halfW + 0.1];
    const zs = [-r.halfL - 0.1, ...r.bayEdges.slice(1, -1), r.halfL + 0.1];
    const h = (i: number, j: number) => TOP - 0.1 + (((i * 7 + j * 5) % 4) / 3) * 1.05;
    for (let j = 0; j < zs.length - 1; j++)
      for (let i = 0; i < xs.length - 1; i++)
        k.surface("ceiling", xs[i], xs[i + 1], zs[j], zs[j + 1], 1, 1, (x, z) => h(x === xs[i] ? i : i + 1, z === zs[j] ? j : j + 1), true);
    zs.slice(1, -1).forEach((z, j) => {
      for (let i = 0; i < xs.length - 1; i++)
        k.bar(j % 2 ? "acid" : "slash", [xs[i], h(i, j + 1) - 0.03, z], [xs[i + 1], h(i + 1, j + 1) - 0.03, z], 0.05, 0.02);
    });
    // sharp-edged blocks to sit on
    for (const [t, a] of [[-0.24, 0.35], [0.2, -0.3]]) {
      k.move(0, 0, t * r.length, a, () => {
        k.contact(2, 0.6, 0.02, 0);
        k.slab("seat", [[-1.1, 0], [0.9, 0], [1.15, 0.45], [-0.95, 0.45]], -0.3, 0.3);
      });
    }
  },
  props: (r) => r.empty.map((e) => ({ model: "metal_stool_01", x: e.side * (r.halfW - 0.6), z: e.z })),
  colliders: (r) => [-0.24, 0.2].map((t) => ({ kind: "box" as const, x: 0, z: t * r.length, hx: 1.05, hz: 0.6 })),
  haze: { color: "#12181c", near: 12, far: 60 },
};
export default expressionism;
