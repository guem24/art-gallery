import * as THREE from "three";
import type { Kit } from "./kit";
import type { Room } from "./layout";

/**
 * Soft shading for rooms that never change: it is worked out once instead of
 * by screen-space passes, which cost two thirds of every frame.
 */

/** Darkens surfaces towards the corners where floor and walls meet. */
export function cornerShade(material: THREE.Material, room: Room) {
  const inner = material.onBeforeCompile;
  const half = { value: new THREE.Vector2(room.halfW, room.halfL) };
  material.onBeforeCompile = (shader, renderer) => {
    inner.call(material, shader, renderer);
    shader.uniforms.uRoomHalf = half;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRoomPos;\nvarying vec3 vRoomNormal;")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvRoomPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRoomNormal = mat3(modelMatrix) * objectNormal;"
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vRoomPos;
varying vec3 vRoomNormal;
uniform vec2 uRoomHalf;
// a plane shades what stands across it, not what lies in it
float shadeFrom(float d, float facing) {
  d = max(d, 0.0);
  return 1.0 - (0.34 * exp(-d * 2.2) + 0.22 * exp(-d * 11.0)) * (1.0 - facing);
}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  vec3 n = abs(normalize(vRoomNormal));
  diffuseColor.rgb *= shadeFrom(vRoomPos.y, n.y)
    * shadeFrom(uRoomHalf.x - abs(vRoomPos.x), n.x)
    * shadeFrom(uRoomHalf.y - abs(vRoomPos.z), n.z);
}`
      );
  };
}

let soft: THREE.Texture | null = null;
/** Blurred rectangle, white with an alpha falloff. */
export function softBox() {
  if (soft) return soft;
  const N = 96;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  const edge = (t: number) => THREE.MathUtils.smootherstep(Math.min(t, 1 - t), 0, 0.3);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      img.data.set([255, 255, 255, 255 * edge((x + 0.5) / N) * edge((y + 0.5) / N)], (y * N + x) * 4);
  ctx.putImageData(img, 0, 0);
  return (soft = new THREE.CanvasTexture(c));
}

let glow: THREE.Texture | null = null;
/** Round falloff of light scattering in the eye. */
export function softGlow() {
  if (glow) return glow;
  const N = 128;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const r = Math.min(1, Math.hypot(x - N / 2 + 0.5, y - N / 2 + 0.5) / (N / 2));
      const a = Math.pow(1 - r, 2) * 0.55 + Math.exp(-r * r * 60) * 0.45 * (1 - r);
      img.data.set([255, 255, 255, 255 * a], (y * N + x) * 4);
    }
  ctx.putImageData(img, 0, 0);
  return (glow = new THREE.CanvasTexture(c));
}

export const shadowMaterial = (opacity: number) =>
  new THREE.MeshBasicMaterial({
    color: "#000000",
    map: softBox(),
    transparent: true,
    opacity,
    depthWrite: false,
    fog: false,
  });

/** One mesh for every contact shadow: behind the frames and under the furniture. */
export function contactGeometry(kit: Kit, room: Room, frameWidth: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  /** Part of a w x h shadow, from (x0, y0) to (x1, y1) in units of -1..1. */
  const patch = (m: THREE.Matrix4, w: number, h: number, x0 = -1, y0 = -1, x1 = 1, y1 = 1) => {
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) {
      const p = new THREE.Vector3((x * w) / 2, (y * h) / 2, 0).applyMatrix4(m);
      pos.push(p.x, p.y, p.z);
      uv.push((x + 1) / 2, (y + 1) / 2);
    }
  };
  for (const s of room.slots) {
    const m = new THREE.Matrix4().makeRotationY(s.rotationY).setPosition(...s.position);
    // the picture lights hang above, so the shadow falls downwards
    const drop = 0.09;
    m.multiply(new THREE.Matrix4().makeTranslation(0, -drop, 0.014));
    const w = s.width + frameWidth * 2 + 0.5;
    const h = s.height + frameWidth * 2 + 0.5;
    // left open where the canvas hangs, so it can never darken the painting
    const x = s.width / w;
    const top = (s.height + drop * 2) / h;
    const bottom = (-s.height + drop * 2) / h;
    patch(m, w, h, -1, top, 1, 1);
    patch(m, w, h, -1, -1, 1, bottom);
    patch(m, w, h, -1, bottom, -x, top);
    patch(m, w, h, x, bottom, 1, top);
  }
  for (const c of kit.contacts) patch(c.matrix.clone().multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)), c.w, c.d);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Evenly spread points along glowing geometry, where halos are drawn. */
export function haloPoints(geometry: THREE.BufferGeometry, step: number) {
  const p = geometry.attributes.position;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const cells = new Map<string, THREE.Vector3>();
  for (let i = 0; i < p.count; i += 3) {
    v.forEach((q, k) => q.fromBufferAttribute(p, i + k));
    let a = v[0], b = v[1];
    for (const [c, d] of [[v[1], v[2]], [v[2], v[0]]]) if (c.distanceToSquared(d) > a.distanceToSquared(b)) [a, b] = [c, d];
    const n = Math.max(1, Math.round(a.distanceTo(b) / step));
    for (let k = 0; k <= n; k++) {
      const q = a.clone().lerp(b, k / n);
      const key = q.toArray().map((t) => Math.round(t / step)).join();
      if (!cells.has(key)) cells.set(key, q);
    }
  }
  return new THREE.BufferGeometry().setFromPoints([...cells.values()]);
}
