"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";
import { useBitmapTextures } from "./bitmap";
import { Kit } from "./kit";
import type { Room } from "./layout";
import { contactGeometry, cornerShade, haloPoints, shadowMaterial, softGlow } from "./shading";
import type { Epoch, MaterialSpec } from "./types";

/** Whether the floor is a real mirror, which draws the room a second time. */
export const mirrors = (epoch: Epoch, lite: boolean) => (epoch.floor.polish ?? 0) > 0 && !lite;

const MAPS = ["color", "normal", "rough"] as const;

/** Every scan a building is made of. */
export const surfaceUrls = (epoch: Epoch) =>
  [...new Set([...Object.values(epoch.materials), epoch.floor].flatMap((s) => (s.tex ? [s.tex] : [])))].flatMap((n) =>
    MAPS.map((m) => `/textures/${n}/${m}.webp`)
  );

const averages = new WeakMap<object, THREE.Color>();
/** Mean colour of a scan, so tints can be given as the colour one wants to see. */
function averageColor(image: CanvasImageSource & object) {
  let avg = averages.get(image);
  if (!avg) {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, 16, 16);
    const d = ctx.getImageData(0, 0, 16, 16).data;
    avg = new THREE.Color(0, 0, 0);
    const px = new THREE.Color();
    for (let i = 0; i < d.length; i += 4)
      avg.add(px.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace));
    avg.multiplyScalar(4 / d.length);
    averages.set(image, avg);
  }
  return avg;
}

/** `spec.color` is the colour the finished surface should average out to. */
function tintFor(color: string | undefined, map?: THREE.Texture) {
  const tint = new THREE.Color(color ?? "#ffffff");
  if (!color || !map?.image) return tint;
  const avg = averageColor(map.image as HTMLImageElement);
  return tint.setRGB(tint.r / Math.max(avg.r, 0.02), tint.g / Math.max(avg.g, 0.02), tint.b / Math.max(avg.b, 0.02));
}

/** Loads each scanned material once and hands out correctly-scaled copies. */
function useSurfaces(specs: Record<string, MaterialSpec>) {
  const names = useMemo(
    () => [...new Set(Object.values(specs).flatMap((s) => (s.tex ? [s.tex] : [])))],
    [specs]
  );
  const loaded = useBitmapTextures(names.flatMap((n) => MAPS.map((m) => `/textures/${n}/${m}.webp`)));
  const surfaces = useMemo(() => {
    const out: Record<string, Partial<Record<(typeof MAPS)[number], THREE.Texture>>> = {};
    for (const [key, spec] of Object.entries(specs)) {
      if (!spec.tex) continue;
      const base = names.indexOf(spec.tex) * MAPS.length;
      out[key] = Object.fromEntries(
        MAPS.map((m, i) => {
          const t = loaded[base + i].clone();
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.repeat.setScalar(1 / (spec.tile ?? 2));
          t.colorSpace = m === "color" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.anisotropy = 8;
          t.needsUpdate = true;
          return [m, t];
        })
      );
    }
    return out;
  }, [specs, names, loaded]);
  useEffect(
    () => () => Object.values(surfaces).forEach((s) => Object.values(s).forEach((t) => t?.dispose())),
    [surfaces]
  );
  return surfaces;
}

function makeMaterial(spec: MaterialSpec, maps: Partial<Record<string, THREE.Texture>> = {}) {
  const painted = spec.paint?.();
  if (spec.blend === "add") {
    return new THREE.MeshBasicMaterial({
      color: spec.color ?? "#ffffff",
      map: painted ?? null,
      transparent: true,
      opacity: spec.opacity ?? 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }
  const m = new THREE.MeshStandardMaterial({
    color: tintFor(spec.color, maps.color),
    map: painted ?? maps.color ?? null,
    normalMap: maps.normal ?? null,
    roughnessMap: maps.rough ?? null,
    roughness: spec.rough ?? (maps.rough ? 1 : 0.7),
    metalness: spec.metal ?? 0,
    side: spec.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    shadowSide: THREE.DoubleSide,
    dithering: true,
  });
  m.normalScale.setScalar(spec.relief ?? 1);
  if (spec.glow) {
    m.emissive.set(spec.glow);
    m.emissiveIntensity = spec.glowStrength ?? 1;
    if (painted) m.emissiveMap = painted;
  }
  if (spec.opacity !== undefined || spec.blend === "alpha") {
    m.transparent = true;
    m.opacity = spec.opacity ?? 1;
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
  }
  return m;
}

/** Faint beams of dusty light falling through the windows along the sun. */
function shaftGeometry(windows: Kit["windows"], from: THREE.Vector3, floor = 0) {
  const pos: number[] = [];
  const col: number[] = [];
  const dir = from.clone().normalize().negate();
  for (const { outline, inward } of windows) {
    if (dir.dot(inward) < 0.12) continue;
    // few, wide facets are enough for a soft beam
    const step = Math.max(1, Math.floor(outline.length / 10));
    const ring = outline.filter((_, i) => i % step === 0);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const reach = (p: THREE.Vector3) => p.clone().addScaledVector(dir, (p.y - floor) / Math.max(-dir.y, 0.15));
      const a2 = reach(a);
      const b2 = reach(b);
      for (const [p, c] of [[a, 1], [b, 1], [b2, 0], [a, 1], [b2, 0], [a2, 0]] as [THREE.Vector3, number][]) {
        pos.push(p.x, p.y, p.z);
        col.push(c, c, c);
      }
    });
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export default function Shell({
  epoch,
  room,
  sunLevel,
  lite,
}: {
  epoch: Epoch;
  room: Room;
  sunLevel: number;
  lite: boolean;
}) {
  const specs = useMemo(() => ({ ...epoch.materials, floor: epoch.floor }), [epoch]);
  const surfaces = useSurfaces(specs);

  const { meshes, shafts, contacts, halos } = useMemo(() => {
    const kit = new Kit(room);
    epoch.build(kit, room);
    const built = kit.build();
    const meshes = [...built].map(([name, geometry]) => {
      const spec = epoch.materials[name];
      if (!spec) throw new Error(`epoch uses unknown material "${name}"`);
      const material = makeMaterial(spec, surfaces[name]);
      if (!spec.glow && !material.transparent) cornerShade(material, room);
      return { name, geometry, spec, material };
    });
    const halos = meshes.flatMap(({ name, geometry, spec }) =>
      spec.halo ? [{ name, geometry: haloPoints(geometry, spec.halo.size / 4), color: spec.glow, ...spec.halo }] : []
    );
    const frameWidth = Math.max(...epoch.frame.profile.map(([o]) => o)) + (epoch.frame.mat ?? 0);
    const contacts = contactGeometry(kit, room, frameWidth);
    const shafts = epoch.sun ? shaftGeometry(kit.windows, new THREE.Vector3(...epoch.sun.from)) : null;
    return { meshes, shafts, contacts, halos };
  }, [epoch, room, surfaces]);

  const floorGeometry = useMemo(() => {
    const kit = new Kit(room);
    kit.surface("floor", -room.halfW - 0.6, room.halfW + 0.6, -room.halfL - 0.6, room.halfL + 0.6, 1, 1, () => 0);
    return kit.build().get("floor")!;
  }, [room]);

  useEffect(
    () => () => {
      meshes.forEach((m) => {
        m.geometry.dispose();
        m.material.dispose();
      });
      shafts?.dispose();
      contacts.dispose();
      halos.forEach((h) => h.geometry.dispose());
    },
    [meshes, shafts, contacts, halos]
  );
  useEffect(() => () => floorGeometry.dispose(), [floorGeometry]);

  const contactMaterial = useMemo(() => shadowMaterial(0.55), []);
  useEffect(() => () => contactMaterial.dispose(), [contactMaterial]);
  // runs before the first render, while the shader can still be extended
  const shaded = useRef(new WeakSet<THREE.Material>());
  const shadeFloor = useCallback(
    (m: THREE.Material | null) => {
      if (!m || shaded.current.has(m)) return;
      shaded.current.add(m);
      cornerShade(m, room);
      m.needsUpdate = true;
    },
    [room]
  );

  const floor = epoch.floor;
  const polish = floor.polish ?? 0;
  const maps = surfaces.floor;
  const floorTint = useMemo(() => tintFor(floor.color, maps?.color), [floor.color, maps]);
  return (
    <group>
      {meshes.map((m) => (
        <mesh
          key={m.name}
          geometry={m.geometry}
          material={m.material}
          castShadow={m.spec.castShadow ?? !(m.spec.blend || m.spec.glow)}
          receiveShadow={!m.spec.blend}
        />
      ))}
      <mesh geometry={floorGeometry} receiveShadow>
        {mirrors(epoch, lite) ? (
          <MeshReflectorMaterial
            ref={shadeFloor as React.Ref<never>}
            map={maps?.color}
            normalMap={maps?.normal}
            roughnessMap={maps?.rough}
            normalScale={new THREE.Vector2(floor.relief ?? 0.5, floor.relief ?? 0.5)}
            color={floorTint}
            roughness={floor.rough ?? 0.6}
            metalness={0}
            resolution={512}
            blur={[260, 90]}
            mixBlur={1.4 - polish}
            mixStrength={polish * 1.5}
            depthScale={0}
            envMapIntensity={0.35}
            mirror={0}
          />
        ) : (
          <meshStandardMaterial
            ref={shadeFloor}
            map={maps?.color}
            normalMap={maps?.normal}
            roughnessMap={maps?.rough}
            normalScale={new THREE.Vector2(floor.relief ?? 0.7, floor.relief ?? 0.7)}
            color={floorTint}
            roughness={floor.rough ?? 0.9}
            envMapIntensity={0.6}
          />
        )}
      </mesh>
      <mesh geometry={contacts} material={contactMaterial} />
      {halos.map((h) => (
        <points key={h.name} geometry={h.geometry} renderOrder={3}>
          <pointsMaterial map={softGlow()} color={h.color} size={h.size} opacity={h.strength} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
        </points>
      ))}
      {shafts && epoch.sun && !lite && (
        <mesh geometry={shafts}>
          <meshBasicMaterial
            vertexColors
            color={epoch.sun.color}
            transparent
            opacity={(epoch.sun.shafts ?? 0.05) * sunLevel}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
}
