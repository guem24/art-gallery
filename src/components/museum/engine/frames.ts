import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FrameSpec } from "./types";

/** Mitred picture frame: the profile is swept around the canvas edge. */
export function frameGeometry(w: number, h: number, spec: FrameSpec): THREE.BufferGeometry {
  const pos: number[] = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = (c: number[], [out, z]: [number, number]) => [c[0] * (w / 2 + out), c[1] * (h / 2 + out), z];
  for (let s = 0; s < 4; s++) {
    const a = corners[s];
    const b = corners[(s + 1) % 4];
    for (let i = 0; i < spec.profile.length - 1; i++) {
      const p = spec.profile[i];
      const q = spec.profile[i + 1];
      const [A, B, C, D] = [at(a, p), at(b, p), at(b, q), at(a, q)];
      pos.push(...A, ...C, ...B, ...A, ...D, ...C);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const parts: THREE.BufferGeometry[] = [g];

  if (spec.beads !== undefined) {
    const bw = w / 2 + spec.beads;
    const bh = h / 2 + spec.beads;
    const z = Math.max(...spec.profile.filter(([o]) => Math.abs(o - spec.beads!) < 0.03).map(([, d]) => d), 0.03);
    const bead = new THREE.IcosahedronGeometry(0.011, 1);
    bead.deleteAttribute("uv");
    const put = (x: number, y: number) => parts.push(bead.clone().translate(x, y, z));
    const nx = Math.round((bw * 2) / 0.034);
    const ny = Math.round((bh * 2) / 0.034);
    for (let i = 0; i <= nx; i++) for (const y of [-bh, bh]) put(-bw + (i / nx) * bw * 2, y);
    for (let i = 1; i < ny; i++) for (const x of [-bw, bw]) put(x, -bh + (i / ny) * bh * 2);
  }

  if (spec.gable) {
    const out = Math.max(...spec.profile.map(([o]) => o));
    const depth = Math.max(...spec.profile.map(([, d]) => d));
    const half = w / 2 + out;
    const rise = Math.min(half * 0.9, 0.75);
    const shape = new THREE.Shape([
      new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise),
    ]);
    const hole = new THREE.Path();
    hole.absarc(0, rise * 0.36, rise * 0.17, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const gable = new THREE.ExtrudeGeometry(shape, { depth: depth * 0.7, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
    gable.deleteAttribute("uv");
    parts.push(gable.translate(0, h / 2 + out, 0));
    for (const x of [-half, half]) {
      const spire = new THREE.ConeGeometry(0.035, 0.36, 6);
      spire.deleteAttribute("uv");
      parts.push(spire.toNonIndexed().translate(x, h / 2 + out + 0.18, depth * 0.4));
    }
    const finial = new THREE.IcosahedronGeometry(0.045, 1);
    finial.deleteAttribute("uv");
    parts.push(finial.translate(0, h / 2 + out + rise + 0.03, depth * 0.4));
  }
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
}

export const FRAMES = {
  gothic: {
    profile: [[0, 0.02], [0.015, 0.05], [0.05, 0.05], [0.07, 0.09], [0.12, 0.09], [0.13, 0]],
    color: "#cfab66", metal: 0.95, rough: 0.36, gable: true,
  },
  classical: {
    profile: [[0, 0.02], [0.012, 0.035], [0.03, 0.035], [0.05, 0.05], [0.09, 0.055], [0.13, 0.085], [0.155, 0.11], [0.18, 0.11], [0.19, 0.08], [0.19, 0]],
    color: "#c4a266", metal: 0.95, rough: 0.34, beads: 0.022,
  },
  dutch: {
    profile: [[0, 0.02], [0.02, 0.045], [0.035, 0.03], [0.05, 0.05], [0.07, 0.038], [0.1, 0.065], [0.15, 0.1], [0.17, 0.085], [0.2, 0.1], [0.21, 0]],
    color: "#1c130d", metal: 0.1, rough: 0.28, beads: 0.012,
  },
  rococo: {
    profile: [[0, 0.02], [0.015, 0.05], [0.04, 0.03], [0.07, 0.045], [0.1, 0.09], [0.14, 0.12], [0.17, 0.1], [0.185, 0.115], [0.2, 0.06], [0.2, 0]],
    color: "#d8bd80", metal: 0.95, rough: 0.28, beads: 0.055,
  },
  salon: {
    profile: [[0, 0.02], [0.02, 0.04], [0.05, 0.045], [0.08, 0.09], [0.13, 0.12], [0.18, 0.12], [0.22, 0.07], [0.24, 0.07], [0.24, 0]],
    color: "#b59258", metal: 0.95, rough: 0.38, beads: 0.03,
  },
  oak: {
    profile: [[0, 0.02], [0.01, 0.04], [0.09, 0.05], [0.1, 0.04], [0.1, 0]],
    color: "#6d4a2c", metal: 0, rough: 0.6,
  },
  painter: {
    profile: [[0, 0.02], [0.01, 0.05], [0.05, 0.04], [0.11, 0.055], [0.12, 0]],
    color: "#efe9dc", metal: 0, rough: 0.55,
  },
  ebony: {
    profile: [[0, 0.02], [0.004, 0.06], [0.05, 0.06], [0.055, 0]],
    color: "#14110f", metal: 0.05, rough: 0.4,
  },
  floater: {
    profile: [[0, 0.01], [0.012, 0.01], [0.012, 0.055], [0.026, 0.055], [0.026, 0]],
    color: "#c9ab82", metal: 0, rough: 0.55,
  },
  white: {
    profile: [[0, 0.02], [0.002, 0.05], [0.035, 0.05], [0.037, 0]],
    color: "#f4f3f0", metal: 0, rough: 0.4,
  },
  brass: {
    profile: [[0, 0.02], [0.004, 0.05], [0.03, 0.05], [0.034, 0]],
    color: "#b98d4a", metal: 0.95, rough: 0.3,
  },
} satisfies Record<string, FrameSpec>;
