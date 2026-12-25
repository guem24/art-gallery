import * as THREE from "three";

let offscreen: THREE.WebGLRenderTarget | null = null;

/**
 * Builds the shaders for `object` without blocking the page. Left to the first
 * draw, they are compiled one after the other while everything stands still.
 * The mirror floor draws into a texture, which needs a second set of shaders.
 */
export async function compileAhead(gl: THREE.WebGLRenderer, object: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene, mirrored: boolean) {
  if (mirrored) {
    offscreen ??= new THREE.WebGLRenderTarget(4, 4);
    const before = gl.getRenderTarget();
    gl.setRenderTarget(offscreen);
    gl.compile(object, camera, scene);
    gl.setRenderTarget(before);
  }
  gl.compile(object, camera, scene);
  const pending = () => (gl.info.programs ?? []).some((p) => !(p as unknown as { isReady(): boolean }).isReady());
  // a driver that never reports back must not keep the doors shut
  const until = performance.now() + 5000;
  while (pending() && performance.now() < until) await new Promise((r) => setTimeout(r, 8));
}
