"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { Clone, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { compileAhead } from "./compile";
import { shadowMaterial } from "./shading";
import type { PropSpec } from "./types";

export const modelUrl = (model: string) => `/models/props/${model}.glb`;

// Never call useGLTF.preload() at module scope: it runs during SSR and hangs.
/** A piece of furniture: centred, standing on the floor (or hanging from y). */
export default function Prop({ model, x, z, y = 0, rotationY = 0, height, tint, hanging, floating, mirrored = true }: PropSpec & { /** the floor reflects it */ mirrored?: boolean }) {
  const { scene } = useGLTF(modelUrl(model));
  const fit = useMemo(() => {
    scene.traverse((o) => {
      // some game assets ship a second, overlapping level of detail
      if (o.name.includes("LOD1")) o.visible = false;
    });
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    return { size, scale: height ? height / size.y : 1, offset: [-centre.x, hanging ? -box.max.y : -box.min.y, -centre.z] as const };
  }, [scene, height, hanging]);
  const object = useMemo(() => {
    if (!tint) return scene;
    const copy = scene.clone(true);
    copy.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      m.color.set(tint);
      mesh.material = m;
    });
    return copy;
  }, [scene, tint]);
  const underneath = useMemo(() => shadowMaterial(0.6), []);
  // appears once its shaders are built, so moving around never stutters
  const group = useRef<THREE.Group>(null);
  const { gl, camera, scene: world } = useThree();
  useLayoutEffect(() => {
    group.current!.visible = false;
  }, []);
  useEffect(() => {
    let gone = false;
    compileAhead(gl, group.current!, camera, world, mirrored).then(() => {
      if (gone) return;
      group.current!.visible = true;
      world.userData.newShadows = true;
    });
    return () => {
      gone = true;
    };
  }, [gl, camera, world, mirrored, object]);
  return (
    <group ref={group} position={[x, y, z]} rotation={[0, rotationY, 0]} scale={fit.scale}>
      <group position={fit.offset as unknown as THREE.Vector3Tuple}>
        <Clone object={object} castShadow receiveShadow />
      </group>
      {!hanging && !floating && (
        <mesh material={underneath} position={[0, 0.005 / fit.scale, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[fit.size.x * 1.3 + 0.12 / fit.scale, fit.size.z * 1.3 + 0.12 / fit.scale]} />
        </mesh>
      )}
    </group>
  );
}
