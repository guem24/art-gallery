import { FRAMES } from "../engine/frames";
import { PROFILE, barrelVault, column, entranceWall, plinth, bench } from "../engine/parts";
import type { Epoch } from "../engine/types";

const ORDER = 4.3;
const SPRING = ORDER + 0.76;

/** A sculpture hall: fluted columns under a coffered, sky-lit barrel vault. */
const neoclassicism: Epoch = {
  room: { width: 11, height: SPRING, bay: 4.2, margin: 0.7, hang: 1.85, maxW: 2.5, maxH: 1.95 },
  floor: { tex: "marble_01", tile: 3.4, color: "#a39c90", polish: 0.55, rough: 0.35, relief: 0.4 },
  materials: {
    wall: { tex: "plastered_wall_04", tile: 3, color: "#8fa6b5", rough: 0.9, relief: 0.5 },
    marble: { tex: "plastered_wall_04", tile: 2.5, color: "#e9e5dc", rough: 0.5, relief: 0.15 },
    vault: { tex: "plastered_wall_04", tile: 3, color: "#d5dce0", rough: 0.85, relief: 0.2, doubleSided: true },
    door: { tex: "wooden_panels", tile: 2.4, color: "#6d4730", relief: 0.2 },
    gilt: { color: "#ccab6c", metal: 0.95, rough: 0.32 },
    leather: { color: "#4c5a63", rough: 0.55 },
  },
  frame: FRAMES.classical,
  sky: { name: "kloofendal_48d_partly_cloudy_puresky" },
  sun: { from: [0.3, 1, 0.16], color: "#fff4e0", intensity: 3.6 },
  bounce: { ceiling: "#eef3f7", walls: "#c4d0d8", floor: "#d9d5cc", strength: 0.58 },
  wash: { color: "#fff6e6", strength: 0.5 },
  build(k, r) {
    k.sides((lx, _n, len) => {
      k.wallPanel("wall", len, 0, SPRING);
      k.moulding("marble", PROFILE.skirting, len, 0);
      k.moulding("marble", PROFILE.rail, len, 0.8);
      k.moulding("marble", PROFILE.entablature, len, ORDER);
      // the entablature steps forward over each pair of columns
      r.bayEdges.forEach((z) => k.box("marble", 0.8, 0.72, 0.62, lx(z), ORDER + 0.36, 0.31));
      const n = Math.round(len / 0.2);
      for (let i = 0; i < n; i++) k.box("marble", 0.09, 0.09, 0.09, -len / 2 + (i + 0.5) * (len / n), ORDER + 0.56, 0.2);
    });
    for (const z of r.bayEdges) for (const s of [-1, 1]) column(k, "marble", s * (r.halfW - 0.36), z, ORDER, 0.23);
    const tympanum = [[-r.halfW, SPRING - 0.1], [r.halfW, SPRING - 0.1]] as [number, number][];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      tympanum.push([Math.cos(a) * r.halfW, SPRING + Math.sin(a) * 2.75]);
    }
    k.wall("back", (len) => {
      k.wallPanel("wall", len, 0, SPRING);
      k.slab("vault", tympanum, -0.4, 0);
      k.moulding("marble", PROFILE.skirting, len, 0);
      k.moulding("marble", PROFILE.rail, len, 0.8);
      k.moulding("marble", PROFILE.entablature, len, ORDER);
      k.surround("marble", { kind: "round", x: 0, y: SPRING + 0.2, w: 2.6, h: 1.3 }, 0.14, 0.08);
      for (let i = 0; i < 9; i++) {
        const a = ((i + 0.5) / 9) * Math.PI;
        k.bar("gilt", [Math.cos(a) * 0.3, SPRING + 0.24 + Math.sin(a) * 0.3, 0.02], [Math.cos(a) * 1.15, SPRING + 0.24 + Math.sin(a) * 1.15, 0.02], 0.035);
      }
    });
    entranceWall(k, { wall: "wall", trim: "marble", door: "door", knob: "gilt", top: SPRING });
    k.wall("front", (len) => {
      k.slab("vault", tympanum, -0.4, 0);
      k.moulding("marble", PROFILE.entablature, len, ORDER);
    });
    barrelVault(k, "vault", "marble", SPRING, 2.75, 1.25, 2.2);
    plinth(k, "marble", 0, 0, 0.85, 0.85);
    for (const t of [-0.25, 0.25]) bench(k, "leather", "marble", 0, t * r.length, 2);
    for (const e of r.empty) plinth(k, "marble", e.side * (r.halfW - 0.75), e.z, 1.15, 0.48);
  },
  props: (r) => [
    { model: "horse_statue_01", x: 0, z: 0, y: 0.85, height: 1.35, rotationY: 0.5 },
    ...r.empty.map((e) => ({ model: "marble_bust_01", x: e.side * (r.halfW - 0.75), z: e.z, y: 1.15, height: 0.66, rotationY: (-e.side * Math.PI) / 2 })),
  ],
  colliders: (r) => [
    { kind: "circle", x: 0, z: 0, r: 0.62 },
    ...[-0.25, 0.25].map((t) => ({ kind: "box" as const, x: 0, z: t * r.length, hx: 0.26, hz: 1 })),
    ...r.bayEdges.flatMap((z) => [-1, 1].map((s) => ({ kind: "circle" as const, x: s * (r.halfW - 0.36), z, r: 0.33 }))),
  ],
};
export default neoclassicism;
