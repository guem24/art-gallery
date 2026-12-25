import * as THREE from "three";
import type { Opening } from "../engine/kit";
import { FRAMES } from "../engine/frames";
import { muralBand } from "../engine/paint";
import { bench, entranceWall } from "../engine/parts";
import type { Epoch } from "../engine/types";

const TOP = 4.9;

/** Earth architecture today: clay walls, sun through screens, painted bands. */
const contemporaryAfrican: Epoch = {
  room: { width: 10.8, height: TOP, bay: 4.4, margin: 1.1, hang: 1.8, maxW: 2.7, maxH: 1.95 },
  floor: { tex: "smooth_concrete_floor", tile: 4, color: "#85604a", polish: 0.34, rough: 0.55, relief: 0.4 },
  materials: {
    clay: { tex: "clay_plaster", tile: 3, color: "#b57f5c", relief: 1.2 },
    pale: { tex: "clay_plaster", tile: 3, color: "#e8c79a", relief: 0.7 },
    timber: { tex: "weathered_planks", tile: 1.4, color: "#744c2d" },
    mural: { paint: muralBand, rough: 0.85 },
    door: { tex: "weathered_planks", tile: 1.4, color: "#5b391f" },
    brass: { color: "#cf9a45", metal: 0.95, rough: 0.35 },
    seat: { color: "#1f5c6b", rough: 0.8 },
  },
  frame: FRAMES.brass,
  sky: { name: "citrus_orchard", rotation: 0.8 },
  sun: { from: [0.72, 0.72, 0.2], color: "#ffdca0", intensity: 6, shafts: 0.05 },
  bounce: { ceiling: "#b07a50", walls: "#e09a68", floor: "#a8714e", strength: 0.72 },
  wash: { color: "#ffe6bc", strength: 0.55 },
  lamps: (r) => [-0.25, 0.25].map((t) => ({ position: [0, 3.4, t * r.length], color: "#ffd6a0", intensity: 16, distance: 15 })),
  build(k, r) {
    // a lattice of diamonds above every painting
    const screen = (cx: number): Opening[] => {
      const out: Opening[] = [];
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 9; i++) {
          const odd = j % 2;
          if (odd && i === 8) continue;
          out.push({ kind: "pointed", x: cx + (i - 4 + odd * 0.5) * 0.34, y: 3.42 + j * 0.31, w: 0.2, h: 0.25 });
        }
      return out;
    };
    k.sides((lx, _n, len) => {
      const holes = r.bayCentres.flatMap((z) => screen(lx(z)));
      k.wallPanel("clay", len, 0, TOP + 0.5, holes, 0.22);
      r.bayCentres.forEach((z) => k.daylight({ kind: "rect", x: lx(z), y: 3.45, w: 2.9, h: 1.15 }));
      // tapering buttresses with projecting timbers, as on Sahelian mosques
      r.bayEdges.forEach((z) => {
        const x = lx(z);
        k.lathe("clay", [[0.44, 0], [0.4, 0.8], [0.32, 2.6], [0.24, 4.2], [0.17, TOP + 0.4], [0, TOP + 0.4]], x, 0, -0.04, 22);
        for (const y of [2.7, 3.5, 4.3]) for (const s of [-0.12, 0.12]) k.bar("timber", [x + s, y, 0], [x + s, y, 0.5], 0.055);
      });
      k.box("pale", len, 0.12, 0.05, 0, 0.06, 0.025);
    });
    k.wall("back", (len) => {
      k.wallPanel("clay", len, 0, TOP + 0.5);
      const g = new THREE.PlaneGeometry(len, 0.95);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3);
      k.add("mural", g, new THREE.Matrix4().makeTranslation(0, 3.95, 0.01), "own");
      k.box("pale", len, 0.12, 0.05, 0, 0.06, 0.025);
    });
    entranceWall(k, { wall: "clay", trim: "pale", door: "door", knob: "brass", top: TOP + 0.5, kind: "round" });
    // pole ceiling
    k.box("pale", r.width + 1, 0.15, r.length + 1, 0, TOP + 0.45, 0);
    const n = Math.round(r.length / 0.36);
    for (let i = 0; i <= n; i++) {
      const z = -r.halfL + (i / n) * r.length;
      k.add("timber", new THREE.CylinderGeometry(0.075, 0.085, r.width + 0.3, 9), new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, TOP + 0.24 + Math.sin(i * 2.3) * 0.015, z));
    }
    for (const x of [-2, 2]) k.add("timber", new THREE.CylinderGeometry(0.14, 0.14, r.length, 12), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, TOP + 0.04, 0));
    for (const t of [-0.24, 0.24]) bench(k, "seat", "timber", 0, t * r.length, 2.2);
    k.contact(1.6, 1.6, 0, 0);
    k.lathe("clay", [[0, 0], [0.78, 0], [0.74, 0.36], [0.7, 0.42], [0, 0.42]], 0, 0, 0, 40);
  },
  props: (r) => [
    { model: "carved_wooden_elephant", x: 0, z: 0, y: 0.42, height: 0.95, rotationY: 0.7 },
    ...[-1, 1].flatMap((s) => [
      { model: "planter_pot_clay", x: s * (r.halfW - 0.6), z: -r.halfL + 0.55, height: 0.62 },
      { model: "brass_vase_03", x: s * (r.halfW - 1.15), z: -r.halfL + 0.42, height: 0.55 },
      { model: "potted_plant_02", x: s * (r.halfW - 0.65), z: r.halfL - 0.6, height: 1 },
    ]),
    ...r.empty.map((e) => ({ model: "brass_vase_03", x: e.side * (r.halfW - 0.6), z: e.z, height: 1.1 })),
  ],
  colliders: (r) => [
    { kind: "circle", x: 0, z: 0, r: 0.8 },
    ...[-0.24, 0.24].map((t) => ({ kind: "box" as const, x: 0, z: t * r.length, hx: 0.26, hz: 1.1 })),
  ],
};
export default contemporaryAfrican;
