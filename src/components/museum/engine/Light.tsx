"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import * as THREE from "three";
import { useBitmapTexture } from "./bitmap";
import { softGlow } from "./shading";
import type { Room } from "./layout";
import type { Epoch, Lamp } from "./types";

export const LIGHT_MODES = ["mysterious", "normal", "bright"] as const;
export type LightMode = (typeof LIGHT_MODES)[number];

export interface LightLevels {
  sun: number;
  bounce: number;
  lamps: number;
  wash: number;
  sky: number;
  art: number;
}

export const LIGHT_LEVELS: Record<LightMode, LightLevels> = {
  mysterious: { sun: 0.14, bounce: 0.24, lamps: 0.75, wash: 1.6, sky: 0.12, art: 0.78 },
  normal: { sun: 1, bounce: 1, lamps: 1, wash: 1, sky: 1, art: 0.92 },
  bright: { sun: 1.25, bounce: 1.7, lamps: 1.4, wash: 0.8, sky: 1.15, art: 1 },
};

/**
 * Indirect light. Renders a tiny stand-in of the room (coloured walls, bright
 * ceiling openings) into an environment map, so every surface picks up the
 * colour of its surroundings and metals have something to reflect.
 */
function Bounce({ epoch, level }: { epoch: Epoch; level: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const { ceiling, walls, floor } = epoch.bounce;
    const probe = new THREE.Scene();
    // surfaces are already coloured, so full-strength bounce would tint twice
    const face = (c: string, k = 1) =>
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).lerp(new THREE.Color("#ffffff"), 0.42).multiplyScalar(k), side: THREE.BackSide });
    const box = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 16), [
      face(walls), face(walls), face(ceiling, 1.3), face(floor, 0.55), face(walls), face(walls),
    ]);
    probe.add(box);
    const glow = new THREE.MeshBasicMaterial({
      color: new THREE.Color(epoch.bounce.glow ?? epoch.sun?.color ?? epoch.wash.color).lerp(new THREE.Color("#ffffff"), 0.5).multiplyScalar(epoch.bounce.glowLevel ?? 3.4),
      side: THREE.DoubleSide,
    });
    const strip = new THREE.PlaneGeometry(1.1, 2);
    for (const z of [-5, 0, 5])
      for (const x of [-3, 3]) {
        const m = new THREE.Mesh(strip, glow);
        m.position.set(x, 2.4, z);
        m.rotation.x = Math.PI / 2;
        probe.add(m);
      }
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromScene(probe, 0.04);
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
      strip.dispose();
      glow.dispose();
      box.geometry.dispose();
      (box.material as THREE.Material[]).forEach((m) => m.dispose());
    };
  }, [epoch, gl, scene]);
  useFrame((_, dt) => {
    scene.environmentIntensity = THREE.MathUtils.damp(scene.environmentIntensity, epoch.bounce.strength * level, 5, dt);
  });
  return null;
}

/** The panorama behind the windows. Loads apart from the room, which can open without it. */
export function Sky({ epoch, level }: { epoch: Epoch; level: number }) {
  const { scene } = useThree();
  const tex = useBitmapTexture(`/skies/${epoch.sky.name}.webp`);
  useEffect(() => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    scene.background = tex;
    scene.backgroundRotation.set(0, epoch.sky.rotation ?? 0, 0);
    return () => {
      scene.background = null;
    };
  }, [tex, scene, epoch]);
  useEffect(() => {
    scene.backgroundIntensity = (epoch.sky.brightness ?? 1) * level;
  }, [scene, epoch, level]);
  return null;
}

/** One sun with one shadow map, redrawn only when furniture arrives or moves. */
function Sun({ epoch, room, level, lite }: { epoch: Epoch; room: Room; level: number; lite: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  const frame = useRef(0);
  const sun = epoch.sun!;
  const animated = !!epoch.extras;
  useEffect(() => {
    const l = light.current;
    if (!l) return;
    const reach = Math.hypot(room.halfL, room.halfW) + 4;
    l.position.set(...sun.from).normalize().multiplyScalar(reach + 12);
    Object.assign(l.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 2 + 26 });
    l.shadow.camera.updateProjectionMatrix();
    l.shadow.autoUpdate = false;
    l.shadow.needsUpdate = true;
    frame.current = 0;
  }, [sun, room]);
  useFrame(() => {
    if (scene.userData.newShadows) {
      scene.userData.newShadows = false;
      frame.current = 0;
    }
    const f = frame.current++;
    if (light.current && (f === 2 || (animated && !lite && f % 3 === 0))) light.current.shadow.needsUpdate = true;
  });
  // furniture arrives one by one: redraw when something new has loaded
  const loaded = useProgress((s) => s.loaded);
  useEffect(() => {
    frame.current = 0;
  }, [loaded]);
  const size = lite || animated ? 2048 : 4096;
  return (
    <directionalLight
      ref={light}
      color={sun.color}
      intensity={sun.intensity * level}
      castShadow
      shadow-mapSize={[size, size]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
    />
  );
}

function LampLight({ lamp, level }: { lamp: Lamp; level: number }) {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime + lamp.position[2];
    const f = lamp.flicker ? 0.94 + Math.sin(t * 9) * 0.025 + Math.sin(t * 13.7) * 0.02 + Math.sin(t * 2.1) * 0.03 : 1;
    ref.current.intensity = lamp.intensity * level * f;
  });
  return (
    <group position={lamp.position}>
      <pointLight ref={ref} color={lamp.color} distance={lamp.distance ?? 16} decay={1.8} />
      {lamp.halo && (
        <sprite scale={lamp.halo} renderOrder={3}>
          <spriteMaterial map={softGlow()} color={lamp.color} opacity={Math.min(1, 0.5 * level)} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
        </sprite>
      )}
    </group>
  );
}

export default function Light({ epoch, room, levels, lite }: { epoch: Epoch; room: Room; levels: LightLevels; lite: boolean }) {
  const lamps = useMemo(() => epoch.lamps?.(room) ?? [], [epoch, room]);
  return (
    <>
      <Bounce epoch={epoch} level={levels.bounce} />
      {epoch.sun && epoch.sun.intensity > 0 && <Sun epoch={epoch} room={room} level={levels.sun} lite={lite} />}
      {lamps.map((l, i) => (
        <LampLight key={i} lamp={l} level={levels.lamps} />
      ))}
      {epoch.haze && <fog attach="fog" args={[epoch.haze.color, epoch.haze.near, epoch.haze.far]} />}
    </>
  );
}
