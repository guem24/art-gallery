"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { resolvePosition, type Collider, type Room, type Slot } from "./layout";

export const EYE = 1.65;

/** Something the visitor can look at and act on. */
export interface Target {
  id: string;
  position: THREE.Vector3;
  normal: THREE.Vector3;
  /** half the width, used to be generous with large objects */
  radius: number;
  reach: number;
}

export interface Glide {
  position: THREE.Vector3;
  yaw: number;
  pitch: number;
}

/** Where to stand to see a painting whole. */
export function viewpoint(slot: Slot, room: Room, colliders: Collider[], fov: number, aspect: number): Glide {
  const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const wanted = Math.max(slot.height / half, slot.width / (half * aspect)) * 0.85 + 0.35;
  const d = THREE.MathUtils.clamp(wanted, 1.7, room.halfW - 0.6);
  const n = new THREE.Vector3(Math.sin(slot.rotationY), 0, Math.cos(slot.rotationY));
  const p = new THREE.Vector3(...slot.position).addScaledVector(n, d);
  const free = resolvePosition(p.x, p.z, room, colliders);
  const to = new THREE.Vector3(...slot.position).sub(new THREE.Vector3(free.x, EYE, free.z));
  return {
    position: new THREE.Vector3(free.x, EYE, free.z),
    yaw: Math.atan2(-to.x, -to.z),
    pitch: Math.atan2(to.y, Math.hypot(to.x, to.z)),
  };
}

const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

/** Walking, collisions and the smooth glides of the guided tour. */
export function Walker({
  room,
  colliders,
  enabled,
  arrows,
  moveRef,
  glideRef,
}: {
  room: Room;
  colliders: Collider[];
  enabled: boolean;
  /** false while the arrow keys belong to the tour */
  arrows: boolean;
  moveRef: React.RefObject<{ x: number; y: number }>;
  glideRef: React.RefObject<Glide | null>;
}) {
  const { camera } = useThree();
  const keys = useRef<Record<string, boolean>>({});
  const vel = useRef(new THREE.Vector3());
  const stride = useRef(0);
  const tmp = useRef({ fwd: new THREE.Vector3(), right: new THREE.Vector3(), wish: new THREE.Vector3(), euler: new THREE.Euler(0, 0, 0, "YXZ") });

  useEffect(() => {
    // keys released while the window is in the background never fire keyup
    const clear = () => {
      keys.current = {};
    };
    const down = (e: KeyboardEvent) => {
      // shortcuts such as Cmd+S: macOS never reports the letter being released
      if (e.metaKey || e.ctrlKey || e.altKey) return clear();
      keys.current[e.code] = true;
    };
    const up = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const { fwd, right, wish, euler } = tmp.current;
    const k = keys.current;
    const m = moveRef.current;
    const steering = MOVE_KEYS.some((c) => k[c] && (arrows || !c.startsWith("Arrow"))) || m.x !== 0 || m.y !== 0;

    const glide = glideRef.current;
    if (glide && !(enabled && steering)) {
      const a = 1 - Math.exp(-dt * 2.6);
      camera.position.lerp(glide.position, a);
      euler.setFromQuaternion(camera.quaternion, "YXZ");
      const turn = THREE.MathUtils.euclideanModulo(glide.yaw - euler.y + Math.PI, Math.PI * 2) - Math.PI;
      euler.set(euler.x + (glide.pitch - euler.x) * a, euler.y + turn * a, 0);
      camera.quaternion.setFromEuler(euler);
      if (camera.position.distanceTo(glide.position) < 0.01 && Math.abs(turn) < 0.003) glideRef.current = null;
      return;
    }
    if (!enabled) return;
    if (steering) glideRef.current = null;

    camera.getWorldDirection(fwd).setY(0).normalize();
    right.set(-fwd.z, 0, fwd.x);
    wish.set(0, 0, 0);
    if (k.KeyW || (arrows && k.ArrowUp)) wish.add(fwd);
    if (k.KeyS || (arrows && k.ArrowDown)) wish.sub(fwd);
    if (k.KeyD || (arrows && k.ArrowRight)) wish.add(right);
    if (k.KeyA || (arrows && k.ArrowLeft)) wish.sub(right);
    wish.addScaledVector(fwd, m.y).addScaledVector(right, m.x);
    if (wish.lengthSq() > 1) wish.normalize();
    wish.multiplyScalar(k.ShiftLeft || k.ShiftRight ? 4.8 : 2.6);

    vel.current.lerp(wish, 1 - Math.exp(-dt * 9));
    const p = camera.position;
    const next = resolvePosition(p.x + vel.current.x * dt, p.z + vel.current.z * dt, room, colliders);
    p.x = next.x;
    p.z = next.z;
    // a barely perceptible gait makes the floor feel solid
    const speed = vel.current.length();
    stride.current += speed * dt * 4.2;
    p.y = THREE.MathUtils.damp(p.y, EYE + Math.sin(stride.current) * 0.012 * Math.min(1, speed / 2), 12, dt);
  });
  return null;
}

/** Drag to look: touch screens, and the mouse while on the guided tour. */
export function DragLook({ enabled, draggedRef, glideRef }: { enabled: boolean; draggedRef: React.RefObject<boolean>; glideRef: React.RefObject<Glide | null> }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    if (!enabled) return;
    const el = gl.domElement;
    const euler = new THREE.Euler(0, 0, 0, "YXZ");
    let id: number | null = null;
    let x = 0, y = 0, moved = 0;
    const down = (e: PointerEvent) => {
      if (id !== null) return;
      id = e.pointerId;
      x = e.clientX;
      y = e.clientY;
      moved = 0;
      draggedRef.current = false;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x;
      const dy = e.clientY - y;
      x = e.clientX;
      y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 8) return;
      draggedRef.current = true;
      glideRef.current = null;
      euler.setFromQuaternion(camera.quaternion, "YXZ");
      euler.set(THREE.MathUtils.clamp(euler.x + dy * 0.0042, -1.4, 1.4), euler.y + dx * 0.0042, 0);
      camera.quaternion.setFromEuler(euler);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === id) id = null;
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [camera, gl, enabled, draggedRef, glideRef]);
  return null;
}

/** Reports what the visitor is standing in front of and looking at. */
export function Gaze({ targets, onChange }: { targets: Target[]; onChange: (id: string | null) => void }) {
  const { camera } = useThree();
  const last = useRef<string | null>(null);
  const frame = useRef(0);
  const dir = useRef(new THREE.Vector3());
  const to = useRef(new THREE.Vector3());
  useFrame(() => {
    if (frame.current++ % 6) return;
    camera.getWorldDirection(dir.current);
    let best: string | null = null;
    let bestScore = Infinity;
    for (const t of targets) {
      to.current.copy(t.position).sub(camera.position);
      const d = to.current.length();
      if (d > t.reach || to.current.dot(t.normal) > 0) continue;
      const angle = dir.current.angleTo(to.current);
      const tolerance = Math.atan2(t.radius, d) + 0.05;
      if (angle < tolerance && angle / tolerance < bestScore) {
        bestScore = angle / tolerance;
        best = t.id;
      }
    }
    if (best !== last.current) {
      last.current = best;
      onChange(best);
    }
  });
  return null;
}
