import * as THREE from "three";

/**
 * Blender "empties" importer.
 *
 * Author a room in Blender at real-world scale (1 unit = 1 m), origin on the
 * floor at the room centre. Drop in Empties (Add ▸ Empty ▸ Plain Axes) wherever
 * dynamic content belongs and NAME them by role + number, e.g.:
 *   easel_01, easel_02 …   → where to stand an easel + painting
 *   candle_01, candle_02 … → where to put a candle
 *   light_01 …             → where to add a warm fill light
 *   spawn                  → where the player starts (optional)
 * Export glTF 2.0 with "Include ▸ Empties" checked.
 *
 * `extractAnchors` pulls those markers back out at runtime so code can place
 * the live, DB-driven content on them — no hand-typed coordinates.
 */
export interface Anchor {
  name: string;
  position: [number, number, number];
  rotationY: number; // Y-euler, radians — which way the empty faces
}

/**
 * Returns every descendant of `root` whose name starts with `prefix`, as a
 * transform in `root`'s local frame (so when the room is mounted at identity,
 * these are world coordinates), sorted naturally by name (…_01, _02, _10).
 */
export function extractAnchors(root: THREE.Object3D, prefix: string): Anchor[] {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const local = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const out: Anchor[] = [];
  const want = prefix.toLowerCase();

  root.traverse((o) => {
    if (o === root || !o.name.toLowerCase().startsWith(want)) return;
    local.copy(inv).multiply(o.matrixWorld);
    local.decompose(pos, quat, scl);
    const e = new THREE.Euler().setFromQuaternion(quat, "YXZ");
    out.push({
      name: o.name,
      position: [pos.x, pos.y, pos.z],
      rotationY: e.y,
    });
  });

  out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return out;
}
