"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Placement probe (?debug): shows where you stand and the exact world point
 * under the crosshair. Press M to log it, for placing props without guessing.
 */
export default function Probe({ out }: { out: React.RefObject<HTMLDivElement | null> }) {
  const { camera, scene } = useThree();
  const ray = useRef(new THREE.Raycaster());
  const frame = useRef(0);
  const hit = useRef<THREE.Vector3 | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "KeyM" && hit.current) console.log("MARK", JSON.stringify(hit.current.toArray().map((v) => +v.toFixed(2))));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useFrame(() => {
    if (frame.current++ % 10 || !out.current) return;
    ray.current.setFromCamera(new THREE.Vector2(), camera);
    hit.current = ray.current.intersectObjects(scene.children, true).find((h) => (h.object as THREE.Mesh).isMesh)?.point ?? null;
    const f = (v: THREE.Vector3 | null) => (v ? v.toArray().map((n) => n.toFixed(2)).join(", ") : "-");
    out.current.textContent = `you ${f(camera.position)}\naim ${f(hit.current)}\nM logs the aim point`;
  });
  return null;
}
