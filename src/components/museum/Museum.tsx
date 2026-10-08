"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Clone, MeshReflectorMaterial, PivotControls, PointerLockControls, Text, useGLTF } from "@react-three/drei";
import type { PointerLockControls as PLCImpl } from "three-stdlib";
import * as THREE from "three";
import gsap from "gsap";
import type { Artist, Painting, Period } from "@/db/queries";
import { EffectComposer, Bloom, Vignette, Noise, N8AO } from "@react-three/postprocessing";
import { useSafeTexture } from "@/lib/useSafeTexture";
import { useIsTouch } from "@/lib/useDevice";
import { extractAnchors } from "@/lib/anchors";

const EYE = 1.65;
const CEILING = 4.2;
const HANG_CENTER = 1.62;
const SLOT = 3.6;
const MARGIN = 2.4;

interface Slot {
  painting: Painting;
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
}

function layoutRoom(paintings: Painting[]) {
  const n = Math.max(paintings.length, 4);
  const size = Math.max(15, (n * SLOT) / 4 + 2 * MARGIN + 2);
  const half = size / 2;
  const wallLen = size - 2 * MARGIN;

  const walls = [
    { rotY: 0, base: new THREE.Vector3(0, 0, -half + 0.12), along: new THREE.Vector3(1, 0, 0) },
    { rotY: -Math.PI / 2, base: new THREE.Vector3(half - 0.12, 0, 0), along: new THREE.Vector3(0, 0, 1) },
    { rotY: Math.PI, base: new THREE.Vector3(0, 0, half - 0.12), along: new THREE.Vector3(-1, 0, 0) },
    { rotY: Math.PI / 2, base: new THREE.Vector3(-half + 0.12, 0, 0), along: new THREE.Vector3(0, 0, -1) },
  ];

  const perWall = Math.ceil(paintings.length / 4);
  const slots: Slot[] = [];
  let idx = 0;
  for (const wall of walls) {
    const count = Math.min(perWall, paintings.length - idx);
    if (count <= 0) break;
    for (let i = 0; i < count; i++) {
      const p = paintings[idx++];
      const t = ((i + 0.5) / count) * wallLen - wallLen / 2;
      const pos = wall.base.clone().addScaledVector(wall.along, t);

      const aspect =
        p.widthPx && p.heightPx ? p.widthPx / p.heightPx : 0.78;
      let h = 1.55;
      let w = h * aspect;
      if (w > 2.6) {
        w = 2.6;
        h = w / aspect;
      }
      if (w < 0.7) {
        w = 0.7;
        h = w / aspect;
      }
      slots.push({
        painting: p,
        position: [pos.x, HANG_CENTER, pos.z],
        rotationY: wall.rotY,
        width: w,
        height: h,
      });
    }
  }
  return { size, slots };
}

const FrameMaterial = () => (
  <meshPhysicalMaterial
    color="#5a4a2f"
    metalness={0.55}
    roughness={0.38}
    clearcoat={0.7}
    clearcoatRoughness={0.25}
  />
);

interface RoomTheme {
  wall: string;
  trim: string;
  ceiling: string;
  floor: "checker" | "parquet" | "stone" | "concrete";
  floorA: string;
  floorB: string;
  lightColor: string;
  columns: boolean;
  benchSeat: string;
  benchLeg: string;
}

const DEFAULT_THEME: RoomTheme = {
  wall: "#8a8276",
  trim: "#2e2a24",
  ceiling: "#1c1a18",
  floor: "parquet",
  floorA: "#8a6740",
  floorB: "#6e4f30",
  lightColor: "#fff2dc",
  columns: false,
  benchSeat: "#3d3528",
  benchLeg: "#181614",
};

const THEMES: Record<string, Partial<RoomTheme>> = {
  "medieval-gothic": { wall: "#4b4336", trim: "#2a241c", ceiling: "#211e19", floor: "stone", floorA: "#6b6354", floorB: "#57503f", lightColor: "#ffdfae", columns: true },
  renaissance: { wall: "#6a5949", trim: "#3a2f25", ceiling: "#262019", floor: "checker", floorA: "#c9bfa8", floorB: "#7a6a55", lightColor: "#ffe9c4", columns: true },
  baroque: { wall: "#3d2c1e", trim: "#b9933f", ceiling: "#1c140d", floor: "parquet", floorA: "#5a3f28", floorB: "#3f2c1b", lightColor: "#ffce8a", columns: false, benchSeat: "#3a281a", benchLeg: "#1a120b" },
  rococo: { wall: "#c2ab97", trim: "#c9a96a", ceiling: "#2e2820", floor: "parquet", floorA: "#b08d57", floorB: "#8a6a42", lightColor: "#fff0d8", columns: true },
  neoclassicism: { wall: "#8d99a4", trim: "#e3e0d5", ceiling: "#23262a", floor: "checker", floorA: "#e3ded2", floorB: "#3c3a38", lightColor: "#fff4e0", columns: true },
  romanticism: { wall: "#33473c", trim: "#1f140f", ceiling: "#16201b", floor: "parquet", floorA: "#6a4a2e", floorB: "#503823", lightColor: "#ffe4b8" },
  realism: { wall: "#5c5546", trim: "#2e2a22", ceiling: "#1e1c16", floor: "parquet", floorA: "#7a5c3a", floorB: "#5e462c", lightColor: "#fff0d0" },
  impressionism: { wall: "#a8a094", trim: "#d6d0c2", ceiling: "#2c2a26", floor: "parquet", floorA: "#a87f4f", floorB: "#8a6740", lightColor: "#fff6e4" },
  "post-impressionism": { wall: "#9a8050", trim: "#5c4a30", ceiling: "#262014", floor: "parquet", floorA: "#8a6740", floorB: "#6e4f30", lightColor: "#fff2d0" },
  expressionism: { wall: "#2f3a40", trim: "#1a1f24", ceiling: "#141a1e", floor: "parquet", floorA: "#4a3826", floorB: "#37291c", lightColor: "#ffe8c0" },
  surrealism: { wall: "#3a3550", trim: "#181628", ceiling: "#15131f", floor: "checker", floorA: "#cfc9bd", floorB: "#23202b", lightColor: "#e8e4ff" },
  "abstract-expressionism": { wall: "#b8b4ac", trim: "#88847c", ceiling: "#34322e", floor: "concrete", floorA: "#9a968e", floorB: "#88847e", lightColor: "#ffffff" },
  "pop-art": { wall: "#c4c0ba", trim: "#2a2a2a", ceiling: "#302e2a", floor: "concrete", floorA: "#b8b4ae", floorB: "#a09c96", lightColor: "#ffffff" },
  "contemporary-african": { wall: "#6e4a32", trim: "#c9a96a", ceiling: "#241a12", floor: "stone", floorA: "#8a6c4e", floorB: "#74583e", lightColor: "#ffe9c8" },
};

function themeFor(slug: string): RoomTheme {
  return { ...DEFAULT_THEME, ...(THEMES[slug] ?? {}) };
}

const LIGHT_MODES = ["mysterious", "normal", "bright"] as const;
type LightMode = (typeof LIGHT_MODES)[number];

interface LightPreset {
  exposure: number;
  ambient: number;
  hemi: number;
  point: number;
  spot: number;
  emissive: number;
  bg: string;
  daylight: boolean;
}

const LIGHT_PRESETS: Record<LightMode, LightPreset> = {
  mysterious: { exposure: 1.05, ambient: 0.07, hemi: 0.05, point: 5, spot: 68, emissive: 0.3, bg: "#020204", daylight: false },
  normal: { exposure: 1.5, ambient: 0.5, hemi: 0.5, point: 22, spot: 55, emissive: 0.22, bg: "#0b0a0d", daylight: false },
  bright: { exposure: 2.0, ambient: 1.15, hemi: 0.95, point: 48, spot: 70, emissive: 0.16, bg: "#15161a", daylight: true },
};

const LIGHT_STORAGE_KEY = "museum-lighting";

function ExposureController({ exposure }: { exposure: number }) {
  const { gl } = useThree();
  useEffect(() => {
    gsap.to(gl, { toneMappingExposure: exposure, duration: 0.7, ease: "power2.out" });
  }, [gl, exposure]);
  return null;
}

function useFloorTexture(theme: RoomTheme, size: number) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d")!;
    const jitter = (hex: string, amt: number) => {
      const n = parseInt(hex.slice(1), 16);
      const r = Math.min(255, Math.max(0, (n >> 16) + Math.round((Math.random() - 0.5) * amt)));
      const g = Math.min(255, Math.max(0, ((n >> 8) & 255) + Math.round((Math.random() - 0.5) * amt)));
      const b = Math.min(255, Math.max(0, (n & 255) + Math.round((Math.random() - 0.5) * amt)));
      return `rgb(${r},${g},${b})`;
    };

    if (theme.floor === "checker") {
      const s = 128;
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          ctx.fillStyle = jitter((x + y) % 2 === 0 ? theme.floorA : theme.floorB, 14);
          ctx.fillRect(x * s, y * s, s, s);
          // marble veins
          ctx.strokeStyle = "rgba(255,255,255,0.07)";
          ctx.lineWidth = 1.2;
          for (let v = 0; v < 3; v++) {
            ctx.beginPath();
            const sx = x * s + Math.random() * s;
            ctx.moveTo(sx, y * s);
            ctx.bezierCurveTo(sx + 30, y * s + 40, sx - 30, y * s + 90, sx + 10, y * s + s);
            ctx.stroke();
          }
        }
    } else if (theme.floor === "parquet") {
      ctx.fillStyle = theme.floorB;
      ctx.fillRect(0, 0, 512, 512);
      const ph = 32;
      const pw = 128;
      for (let row = 0; row < 512 / ph; row++) {
        const off = (row % 4) * (pw / 2);
        for (let x = -1; x < 512 / pw + 1; x++) {
          ctx.fillStyle = jitter(theme.floorA, 26);
          ctx.fillRect(x * pw + off + 1, row * ph + 1, pw - 2, ph - 2);
          // wood grain
          ctx.strokeStyle = "rgba(0,0,0,0.10)";
          ctx.lineWidth = 1;
          for (let g = 0; g < 3; g++) {
            const gy = row * ph + 6 + g * 9 + Math.random() * 3;
            ctx.beginPath();
            ctx.moveTo(x * pw + off + 4, gy);
            ctx.lineTo(x * pw + off + pw - 4, gy + (Math.random() - 0.5) * 4);
            ctx.stroke();
          }
        }
      }
    } else if (theme.floor === "stone") {
      const s = 256;
      for (let y = 0; y < 2; y++)
        for (let x = 0; x < 2; x++) {
          ctx.fillStyle = jitter((x + y) % 2 === 0 ? theme.floorA : theme.floorB, 18);
          ctx.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
        }
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, 512, 512);
      ctx.beginPath();
      ctx.moveTo(256, 0);
      ctx.lineTo(256, 512);
      ctx.moveTo(0, 256);
      ctx.lineTo(512, 256);
      ctx.stroke();
    } else {
      ctx.fillStyle = theme.floorA;
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = `rgba(${Math.random() > 0.5 ? "255,255,255" : "0,0,0"},${Math.random() * 0.05})`;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(size / 4.2, size / 4.2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [theme, size]);
}

function Bench({ theme, position, rotationY = 0 }: { theme: RoomTheme; position: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* upholstered seat */}
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.13, 0.62]} />
        <meshPhysicalMaterial color={theme.benchSeat} roughness={0.55} clearcoat={0.35} clearcoatRoughness={0.5} />
      </mesh>
      {/* wooden frame */}
      <mesh position={[0, 0.41, 0]} castShadow>
        <boxGeometry args={[2.2, 0.07, 0.68]} />
        <meshStandardMaterial color={theme.benchLeg} roughness={0.4} metalness={0.08} />
      </mesh>
      {/* turned legs */}
      {([[-0.95, 0.24], [0.95, 0.24], [-0.95, -0.24], [0.95, -0.24]] as const).map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.035, 0.05, 0.38, 12]} />
            <meshStandardMaterial color={theme.benchLeg} roughness={0.42} metalness={0.1} />
          </mesh>
          <mesh position={[0, 0.025, 0]}>
            <cylinderGeometry args={[0.055, 0.06, 0.05, 12]} />
            <meshStandardMaterial color={theme.benchLeg} roughness={0.42} metalness={0.1} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Column({ theme, position }: { theme: RoomTheme; position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.15, 0]} castShadow>
        <boxGeometry args={[0.62, 0.3, 0.62]} />
        <meshStandardMaterial color={theme.trim} roughness={0.6} />
      </mesh>
      <mesh position={[0, CEILING / 2, 0]} castShadow>
        <cylinderGeometry args={[0.21, 0.25, CEILING - 0.6, 20]} />
        <meshStandardMaterial color={theme.wall} roughness={0.75} />
      </mesh>
      <mesh position={[0, CEILING - 0.18, 0]}>
        <boxGeometry args={[0.6, 0.24, 0.6]} />
        <meshStandardMaterial color={theme.trim} roughness={0.6} />
      </mesh>
    </group>
  );
}

/* ============================================================================
 *  Baroque scenery — a detailed "Layers of Fear" style library that wraps the
 *  paintings: wood-panelled walls, bookshelves, an ornate desk under a
 *  chandelier, an oriental rug, wall sconces, curtained windows. Everything
 *  here renders ONLY for the baroque period; all other galleries are untouched.
 * ========================================================================== */

/** Dark walnut wall panelling (wainscot grid) drawn once and tiled. */
function useWoodPanelTexture(enabled: boolean, size: number) {
  return useMemo(() => {
    if (!enabled) return null;
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d")!;
    // stile (the raised wood between panels)
    ctx.fillStyle = "#4a3522";
    ctx.fillRect(0, 0, 512, 512);
    // vertical grain across the whole cell
    for (let i = 0; i < 240; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.06})`;
      ctx.lineWidth = 1;
      const x = Math.random() * 512;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (Math.random() - 0.5) * 8, 512);
      ctx.stroke();
    }
    // recessed panel
    const inset = 54;
    ctx.fillStyle = "#34240f";
    ctx.fillRect(inset, inset, 512 - inset * 2, 512 - inset * 2);
    // panel grain
    for (let i = 0; i < 120; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.05})`;
      const x = inset + Math.random() * (512 - inset * 2);
      ctx.beginPath();
      ctx.moveTo(x, inset);
      ctx.lineTo(x + (Math.random() - 0.5) * 6, 512 - inset);
      ctx.stroke();
    }
    // bevel — light top/left, dark bottom/right
    ctx.lineWidth = 10;
    ctx.strokeStyle = "rgba(255,225,180,0.16)";
    ctx.beginPath();
    ctx.moveTo(inset, 512 - inset);
    ctx.lineTo(inset, inset);
    ctx.lineTo(512 - inset, inset);
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.moveTo(512 - inset, inset);
    ctx.lineTo(512 - inset, 512 - inset);
    ctx.lineTo(inset, 512 - inset);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.max(2, Math.round(size / 1.4)), 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [enabled, size]);
}

// Real GLB bookcases (CC-BY, credited in public/models/bookshelfs/credits).
// NB: don't call useGLTF.preload() at module scope — it runs during SSR and
// the glTF loader hangs on the browser-relative URL in Node. The models load
// on demand inside the (client-only) Canvas via useGLTF + Suspense.
const BOOKSHELF_MODELS = [
  "/models/bookshelfs/antique_wooden_bookcase_-_game_model.glb", // Lorenzo Drago
  "/models/bookshelfs/bookshelf_dark_wood_w_books.glb", // Tigrotto
] as const;

/**
 * Loads a glTF model and fits it into a target box: uniformly scaled to the
 * tightest of maxW/maxH/maxD, horizontally centred, and sitting on the floor.
 * `faceFlip` rotates it 180° if the model's front points the wrong way.
 */
function GltfFurniture({
  url,
  position,
  rotationY = 0,
  maxW,
  maxH,
  maxD,
  faceFlip = false,
}: {
  url: string;
  position: [number, number, number];
  rotationY?: number;
  maxW: number;
  maxH: number;
  maxD: number;
  faceFlip?: boolean;
}) {
  const { scene } = useGLTF(url);
  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const scale = Math.min(maxW / size.x, maxH / size.y, maxD / size.z);
    return { scale, cx: center.x, cz: center.z, minY: box.min.y };
  }, [scene, maxW, maxH, maxD]);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group scale={fit.scale} rotation={[0, faceFlip ? Math.PI : 0, 0]}>
        <group position={[-fit.cx, -fit.minY, -fit.cz]}>
          <Clone object={scene} />
        </group>
      </group>
    </group>
  );
}

/** Worn oriental rug for under the desk. */
function useRugTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#6e241f"; // deep red field
    ctx.fillRect(0, 0, 512, 512);
    const band = (inset: number, color: string, lw: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.strokeRect(inset, inset, 512 - inset * 2, 512 - inset * 2);
    };
    band(14, "#1f3550", 18); // navy border
    band(30, "#c9a96a", 4);
    band(58, "#2a5a52", 10);
    band(74, "#c9a96a", 3);
    // central medallion
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#1f3550";
    ctx.fillRect(-110, -110, 220, 220);
    ctx.fillStyle = "#c9a96a";
    ctx.fillRect(-80, -80, 160, 160);
    ctx.fillStyle = "#6e241f";
    ctx.fillRect(-52, -52, 104, 104);
    ctx.fillStyle = "#d8cdb0";
    ctx.fillRect(-22, -22, 44, 44);
    ctx.restore();
    // scattered motifs
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = ["#c9a96a", "#2a5a52", "#d8cdb0", "#1f3550"][i % 4];
      const x = 90 + Math.random() * 332;
      const y = 90 + Math.random() * 332;
      ctx.fillRect(x, y, 5, 5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);
}

/** Simple painted globe surface. */
function useGlobeTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#1d3b4a"; // ocean
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = "#6b6a3a"; // landmasses
    for (let i = 0; i < 22; i++) {
      ctx.beginPath();
      ctx.ellipse(Math.random() * 256, Math.random() * 128, 8 + Math.random() * 26, 6 + Math.random() * 18, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

/**
 * A warm point light with candle-like flicker (layered sines + a little
 * noise). Reused for the desk-lamp glow now and the real candle flames next.
 * Set `castShadow` for flames that should throw a dancing shadow.
 */
function FlickerLight({
  position,
  color = "#ffcf8a",
  intensity = 3,
  distance = 6,
  castShadow = false,
}: {
  position: [number, number, number];
  color?: string;
  intensity?: number;
  distance?: number;
  castShadow?: boolean;
}) {
  const ref = useRef<THREE.PointLight>(null);
  useFrame((s) => {
    if (!ref.current) return;
    const t = s.clock.elapsedTime;
    const f =
      0.84 +
      Math.sin(t * 11 + position[0]) * 0.06 +
      Math.sin(t * 17.3 + position[2]) * 0.045 +
      (Math.random() - 0.5) * 0.08;
    ref.current.intensity = intensity * f;
  });
  return (
    <pointLight
      ref={ref}
      position={position}
      color={color}
      intensity={intensity}
      distance={distance}
      decay={1.8}
      castShadow={castShadow}
      shadow-mapSize-width={castShadow ? 512 : undefined}
      shadow-mapSize-height={castShadow ? 512 : undefined}
      shadow-bias={-0.0005}
    />
  );
}

/* ============================================================================
 *  Room-model gallery — instead of a procedural room, load a whole GLB room
 *  (the library) and stand the paintings on easels down a central aisle.
 *  Used for the Renaissance period (the book-lined room reads scholarly).
 * ========================================================================== */

const RM_MODEL = "/models/room/library.glb";
// measured bounding box of library.glb, in the model's own units
const RM_BBOX = { cx: -0.57, cz: -0.36, minY: 2.14, sx: 4.48, sy: 3.0, sz: 4.82 };
// The model is authored small (3-unit ceiling) but depicts a GRAND library,
// so at 1 unit = 1 m everything looks miniature. Scale the whole room up to a
// realistic grand-library ceiling height — one number to tune the feel.
const RM_TARGET_CEILING = 9;
const RM_SCALE = RM_TARGET_CEILING / RM_BBOX.sy; // ~3.0×
const RM_HALF_X = (RM_BBOX.sx / 2) * RM_SCALE; // world half-width  ~6.7 m
const RM_HALF_Z = (RM_BBOX.sz / 2) * RM_SCALE; // world half-depth  ~7.2 m
// walkable area = interior minus a margin so the player can't reach the walls
const RM_BOUNDS = {
  minX: -(RM_HALF_X - 1.2),
  maxX: RM_HALF_X - 1.2,
  minZ: -(RM_HALF_Z - 1.2),
  maxZ: RM_HALF_Z - 1.2,
};

const EASEL_MODEL = "/models/easels/wooden_easel_stand_-_game_asset.glb";
const EASEL_TARGET_H = 1.85; // metres tall after scaling
// where the canvas sits on the easel's ledge (tune to the model)
const EASEL_PAINT = { y: 1.12, z: 0.16, tilt: -0.12 };

/** A GLB wooden easel holding one painting on its ledge (clickable). */
function EaselPainting({
  painting,
  position,
  rotationY,
  onInspect,
}: {
  painting: Painting;
  position: [number, number, number];
  rotationY: number;
  onInspect: (p: Painting) => void;
}) {
  const { scene } = useGLTF(EASEL_MODEL);
  const fit = useMemo(() => {
    // the model ships two overlapping LODs — keep LOD0, hide the LOD1 dupe
    scene.traverse((o) => {
      if (o.name.includes("LOD1")) o.visible = false;
    });
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    return { scale: EASEL_TARGET_H / size.y, cx: center.x, cz: center.z, minY: box.min.y };
  }, [scene]);

  const tex = useSafeTexture(painting.imageMediumUrl);
  const [hover, setHover] = useState(false);
  const aspect = painting.widthPx && painting.heightPx ? painting.widthPx / painting.heightPx : 0.78;
  let w = 0.6;
  let h = w / aspect;
  if (h > 0.82) { h = 0.82; w = h * aspect; }
  if (h < 0.42) { h = 0.42; w = h * aspect; }
  const F = 0.035;
  const wood = <meshStandardMaterial color="#3a2a1a" roughness={0.7} metalness={0.05} />;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* the easel model: scaled to target height, floor-aligned, centred */}
      <group scale={fit.scale}>
        <group position={[-fit.cx, -fit.minY, -fit.cz]}>
          <Clone object={scene} />
        </group>
      </group>
      {/* the painting, leaning back on the ledge */}
      <group position={[0, EASEL_PAINT.y, EASEL_PAINT.z]} rotation={[EASEL_PAINT.tilt, 0, 0]}>
        <mesh position={[0, h / 2 + F / 2, 0]}>
          <boxGeometry args={[w + F * 2, F, 0.05]} />
          {wood}
        </mesh>
        <mesh position={[0, -h / 2 - F / 2, 0]}>
          <boxGeometry args={[w + F * 2, F, 0.05]} />
          {wood}
        </mesh>
        <mesh position={[-w / 2 - F / 2, 0, 0]}>
          <boxGeometry args={[F, h, 0.05]} />
          {wood}
        </mesh>
        <mesh position={[w / 2 + F / 2, 0, 0]}>
          <boxGeometry args={[F, h, 0.05]} />
          {wood}
        </mesh>
        <mesh
          position={[0, 0, 0.03]}
          onClick={(e) => {
            e.stopPropagation();
            onInspect(painting);
          }}
          onPointerOver={() => setHover(true)}
          onPointerOut={() => setHover(false)}
        >
          <planeGeometry args={[w, h]} />
          {tex ? (
            <meshStandardMaterial key="tex" map={tex} roughness={0.85} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.28} />
          ) : (
            <meshStandardMaterial key="plain" color="#181715" />
          )}
        </mesh>
        {hover && (
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[w + 0.18, h + 0.18]} />
            <meshBasicMaterial color="#c9a96a" transparent opacity={0.1} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/** A lit candle: wax + animated flame + warm flickering point light. */
function Candle({
  position,
  castShadow = false,
}: {
  position: [number, number, number];
  castShadow?: boolean;
}) {
  const flame = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    if (flame.current) {
      const t = s.clock.elapsedTime;
      flame.current.scale.set(1, 1 + Math.sin(t * 16 + position[0] * 4) * 0.16, 1);
    }
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.11, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.03, 0.034, 0.22, 12]} />
        <meshStandardMaterial color="#e8dcc0" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.23, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.02, 6]} />
        <meshStandardMaterial color="#161616" />
      </mesh>
      <mesh ref={flame} position={[0, 0.27, 0]}>
        <coneGeometry args={[0.018, 0.06, 8]} />
        <meshStandardMaterial color="#fff1b8" emissive="#ffcb6a" emissiveIntensity={2.6} toneMapped={false} />
      </mesh>
      <FlickerLight position={[0, 0.3, 0]} color="#ffcf86" intensity={2.4} distance={3.6} castShadow={castShadow} />
    </group>
  );
}

// Candle positions in WORLD coords (human scale, NOT inside the scaled room).
// Captured with the ?debug probe (press M on each holder) — exact, not guessed.
// First test batch: 5 holders on the left (-x) wall.
const RM_CANDLE_SPOTS: [number, number, number][] = [
  [-3.86, 1.31, -1.62],
  [-3.87, 1.28, -4.88],
  [-3.87, 1.29, -2.31],
  [-3.87, 1.31, 0.95],
  [-3.88, 1.29, 1.62],
];

/** Loads the GLB room and arranges easels in two rows along a central aisle. */
function RoomModelGallery({
  paintings,
  preset,
  onInspect,
  edit,
}: {
  paintings: Painting[];
  preset: LightPreset;
  onInspect: (p: Painting) => void;
  edit: { onMove: (i: number, p: [number, number, number]) => void } | null;
}) {
  const { scene } = useGLTF(RM_MODEL);
  const easels = useMemo(() => {
    const shown = paintings.slice(0, 8);
    // square formation: two easels per side, all facing the centre, so the
    // visitor stands in the middle and turns to view. Sits clear of the pillars.
    const S = Math.min(2.8, RM_HALF_X * 0.42); // half-size of the square
    const o = S * 0.42; // each easel's offset from the centre of its side
    const ring: { position: [number, number, number]; rotationY: number }[] = [
      { position: [-o, 0, S], rotationY: Math.PI },      // far (+z) side
      { position: [o, 0, S], rotationY: Math.PI },
      { position: [S, 0, o], rotationY: -Math.PI / 2 },  // right (+x) side
      { position: [S, 0, -o], rotationY: -Math.PI / 2 },
      { position: [o, 0, -S], rotationY: 0 },            // near (-z) side
      { position: [-o, 0, -S], rotationY: 0 },
      { position: [-S, 0, -o], rotationY: Math.PI / 2 }, // left (-x) side
      { position: [-S, 0, o], rotationY: Math.PI / 2 },
    ];
    return shown.map((p, i) => ({ p, position: ring[i].position, rotationY: ring[i].rotationY }));
  }, [paintings]);
  const lightY = RM_TARGET_CEILING - 1.4;
  return (
    <group>
      {/* scale the whole room up around the origin, after re-origining it to
          floor=0 / centred in the model's own units */}
      <group scale={RM_SCALE}>
        <primitive object={scene} position={[-RM_BBOX.cx, -RM_BBOX.minY, -RM_BBOX.cz]} />
      </group>
      {/* one soft overhead fill so the centre isn't pitch black — the ring of
          candles does the rest, so "mysterious" reads as a candle-lit hall */}
      <pointLight position={[4, lightY, 4]} intensity={preset.point * 0.4 + 1.5} distance={RM_HALF_X * 4} decay={1.6} color="#ffe2b0" />
      {easels.map((e) => (
        <EaselPainting key={e.p.id} painting={e.p} position={e.position} rotationY={e.rotationY} onInspect={onInspect} />
      ))}
      {edit
        ? // drag-to-place: each candle gets a gizmo; world matrix → coords
          RM_CANDLE_SPOTS.map((init, i) => (
            <group key={`ec${i}`} position={init}>
              <PivotControls
                disableRotations
                disableScaling
                depthTest={false}
                scale={0.7}
                lineWidth={2.5}
                onDrag={(_l, _dl, w) => {
                  const p = new THREE.Vector3().setFromMatrixPosition(w);
                  edit.onMove(i, [
                    Math.round(p.x * 100) / 100,
                    Math.round(p.y * 100) / 100,
                    Math.round(p.z * 100) / 100,
                  ]);
                }}
              >
                <Candle position={[0, 0, 0]} />
              </PivotControls>
            </group>
          ))
        : RM_CANDLE_SPOTS.map((pos, i) => <Candle key={`candle${i}`} position={pos} />)}
    </group>
  );
}

// Registry of Blender-authored room GLBs (real scale, origin = floor centre,
// with named empties). Add a period here once its room is exported, e.g.:
//   "gothic": "/models/room/gothic_hall.glb",
const BLENDER_ROOMS: Record<string, string> = {};

/**
 * Renders a Blender-authored room and places the dynamic content on its named
 * empties: easel_* → easels with paintings, candle_* → candles, light_* →
 * warm fills. Author the room at real scale so anchors are world coordinates.
 */
function BlenderRoomGallery({
  url,
  paintings,
  preset,
  onInspect,
}: {
  url: string;
  paintings: Painting[];
  preset: LightPreset;
  onInspect: (p: Painting) => void;
}) {
  const { scene } = useGLTF(url);
  const easels = useMemo(() => extractAnchors(scene, "easel"), [scene]);
  const candles = useMemo(() => extractAnchors(scene, "candle"), [scene]);
  const lights = useMemo(() => extractAnchors(scene, "light"), [scene]);
  const shown = useMemo(
    () => paintings.slice(0, Math.max(easels.length, 1)),
    [paintings, easels.length]
  );
  return (
    <group>
      <primitive object={scene} />
      {easels.length > 0 &&
        shown.map((p, i) => {
          const a = easels[i % easels.length];
          return (
            <EaselPainting
              key={p.id}
              painting={p}
              position={a.position}
              rotationY={a.rotationY}
              onInspect={onInspect}
            />
          );
        })}
      {candles.map((a, i) => (
        <Candle key={`bc${i}`} position={a.position} />
      ))}
      {lights.map((a, i) => (
        <pointLight
          key={`bl${i}`}
          position={a.position}
          intensity={preset.point * 0.4 + 2}
          distance={9}
          decay={1.7}
          color="#ffe2b0"
        />
      ))}
      {/* soft overhead fill so the room is never pitch black */}
      <pointLight position={[0, 4.5, 0]} intensity={preset.point * 0.3 + 1} distance={22} decay={1.6} color="#ffe2b0" />
    </group>
  );
}

function Chandelier({ y }: { y: number }) {
  const g = useRef<THREE.Group>(null);
  const l = useRef<THREE.PointLight>(null);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    if (g.current) {
      g.current.rotation.z = Math.sin(t * 0.5) * 0.015;
      g.current.rotation.x = Math.cos(t * 0.4) * 0.012;
    }
    if (l.current) l.current.intensity = 5.5 + Math.sin(t * 7) * 0.6 + (Math.random() - 0.5) * 0.5;
  });
  const arms = 6;
  const R = 0.5;
  const DROP = 0.95; // how far the fixture hangs below the ceiling
  const iron = <meshStandardMaterial color="#241a0e" metalness={0.85} roughness={0.45} />;
  return (
    <group position={[0, y, 0]}>
      {/* ceiling rose + chain dropping down */}
      <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[0.09, 0.07, 0.08, 16]} />
        {iron}
      </mesh>
      <mesh position={[0, -DROP / 2, 0]}>
        <cylinderGeometry args={[0.012, 0.012, DROP, 8]} />
        {iron}
      </mesh>
      <group ref={g} position={[0, -DROP, 0]}>
        <mesh>
          <sphereGeometry args={[0.08, 16, 16]} />
          {iron}
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R, 0.028, 12, 40]} />
          {iron}
        </mesh>
        {Array.from({ length: arms }).map((_, i) => {
          const a = (i / arms) * Math.PI * 2;
          return (
            <mesh key={`arm${i}`} position={[(Math.cos(a) * R) / 2, 0, (Math.sin(a) * R) / 2]} rotation={[0, -a, 0]}>
              <boxGeometry args={[R, 0.02, 0.02]} />
              {iron}
            </mesh>
          );
        })}
        {Array.from({ length: arms }).map((_, i) => {
          const a = (i / arms) * Math.PI * 2;
          const x = Math.cos(a) * R;
          const z = Math.sin(a) * R;
          return (
            <group key={`c${i}`} position={[x, 0, z]}>
              <mesh position={[0, 0.06, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.14, 8]} />
                {iron}
              </mesh>
              <mesh position={[0, 0.16, 0]}>
                <cylinderGeometry args={[0.03, 0.025, 0.1, 10]} />
                <meshStandardMaterial color="#e6d9b0" roughness={0.7} />
              </mesh>
              <mesh position={[0, 0.25, 0]}>
                <sphereGeometry args={[0.035, 12, 12]} />
                <meshStandardMaterial color="#fff0b0" emissive="#ffd27a" emissiveIntensity={1.7} />
              </mesh>
            </group>
          );
        })}
      </group>
      <pointLight ref={l} position={[0, -DROP, 0]} color="#ffce86" intensity={5.5} distance={15} decay={1.5} />
    </group>
  );
}

function WallSconce({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const f = useRef<THREE.MeshStandardMaterial>(null);
  useFrame((s) => {
    if (f.current) f.current.emissiveIntensity = 1.3 + Math.sin(s.clock.elapsedTime * 8 + position[0] * 3) * 0.35;
  });
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0, 0.04]}>
        <boxGeometry args={[0.08, 0.2, 0.06]} />
        <meshStandardMaterial color="#2a1f12" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.13, 0.12]} rotation={[Math.PI / 2.4, 0, 0]}>
        <cylinderGeometry args={[0.03, 0.025, 0.12, 10]} />
        <meshStandardMaterial color="#7a6a40" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.22, 0.16]}>
        <cylinderGeometry args={[0.02, 0.024, 0.12, 10]} />
        <meshStandardMaterial color="#e8dcb8" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.31, 0.16]}>
        <sphereGeometry args={[0.045, 12, 12]} />
        {/* emissive only — keeps the dynamic-light count safe alongside the
            per-painting spotlights; the chandelier + desk lamps light the room */}
        <meshStandardMaterial ref={f} color="#fff0b0" emissive="#ffcf80" emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

function Globe({ position }: { position: [number, number, number] }) {
  const ball = useRef<THREE.Mesh>(null);
  const tex = useGlobeTexture();
  useFrame((_, dt) => {
    if (ball.current) ball.current.rotation.y += dt * 0.15;
  });
  const brass = <meshStandardMaterial color="#7a5a2a" metalness={0.8} roughness={0.4} />;
  return (
    <group position={position}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.16, 0.3, Math.sin(a) * 0.16]} rotation={[0, -a, 0.16]} castShadow>
            <cylinderGeometry args={[0.018, 0.022, 0.62, 8]} />
            {brass}
          </mesh>
        );
      })}
      <mesh position={[0, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.27, 0.012, 8, 32]} />
        {brass}
      </mesh>
      <mesh ref={ball} position={[0, 0.62, 0]} rotation={[0, 0, 0.4]} castShadow>
        <sphereGeometry args={[0.24, 32, 24]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
    </group>
  );
}

function BookStack({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const cols = ["#5b2a22", "#3a4a2f", "#2c3a52", "#6b4a2a"];
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[Math.sin(i * 2) * 0.02, 0.04 + i * 0.07, 0]} rotation={[0, i * 0.22, 0]} castShadow>
          <boxGeometry args={[0.34 - i * 0.02, 0.06, 0.26]} />
          <meshStandardMaterial color={cols[i % cols.length]} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/** Heavy drapes over a dark window — the LoF "covered window" mood. */
function Curtain({ position, rotationY = 0, height }: { position: [number, number, number]; rotationY?: number; height: number }) {
  const fabric = "#3a2230";
  const fabricDark = "#2a1822";
  const h = height - 0.3;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* dark glass behind */}
      <mesh position={[0, h / 2 + 0.15, 0.0]}>
        <planeGeometry args={[0.95, h * 0.85]} />
        <meshStandardMaterial color="#0a0a12" roughness={0.35} metalness={0.25} />
      </mesh>
      {/* window muntins */}
      <mesh position={[0, h / 2 + 0.15, 0.01]}>
        <boxGeometry args={[0.03, h * 0.85, 0.02]} />
        <meshStandardMaterial color="#1a1208" />
      </mesh>
      <mesh position={[0, h / 2 + 0.15, 0.01]}>
        <boxGeometry args={[0.95, 0.03, 0.02]} />
        <meshStandardMaterial color="#1a1208" />
      </mesh>
      {/* pelmet */}
      <mesh position={[0, height - 0.25, 0.1]}>
        <boxGeometry args={[1.7, 0.32, 0.14]} />
        <meshStandardMaterial color={fabricDark} roughness={0.95} />
      </mesh>
      {/* drape folds */}
      {[-0.66, -0.42, 0.42, 0.66].map((x, i) => (
        <mesh key={i} position={[x, h / 2 + 0.05, 0.06]}>
          <boxGeometry args={[0.24, h, 0.08]} />
          <meshStandardMaterial color={i === 1 || i === 2 ? fabricDark : fabric} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

/** Places all baroque furniture relative to the procedurally-sized room. */
function BaroqueScenery({ size, slots, theme }: { size: number; slots: Slot[]; theme: RoomTheme }) {
  const half = size / 2;
  const wallLen = size - 2 * MARGIN;
  const rugTex = useRugTexture();
  const shelfMaxW = Math.min(2.3, MARGIN * 0.9 + 0.4);
  const shelfMaxH = CEILING - 0.5;

  // same four walls layoutRoom uses
  const walls = [
    { rotY: 0, base: new THREE.Vector3(0, 0, -half + 0.12), along: new THREE.Vector3(1, 0, 0) },
    { rotY: -Math.PI / 2, base: new THREE.Vector3(half - 0.12, 0, 0), along: new THREE.Vector3(0, 0, 1) },
    { rotY: Math.PI, base: new THREE.Vector3(0, 0, half - 0.12), along: new THREE.Vector3(-1, 0, 0) },
    { rotY: Math.PI / 2, base: new THREE.Vector3(-half + 0.12, 0, 0), along: new THREE.Vector3(0, 0, -1) },
  ];

  // real GLB bookcases (alternating the two models) tucked into the empty
  // wall margins; the +z entrance wall gets curtained windows instead
  const shelfNodes: React.ReactNode[] = [];
  walls.forEach((w, wi) => {
    const inward = new THREE.Vector3(Math.sin(w.rotY), 0, Math.cos(w.rotY));
    const isWindowWall = wi === 2;
    [-1, 1].forEach((sgn, si) => {
      const t = sgn * (wallLen / 2 + MARGIN / 2 - 0.1);
      if (isWindowWall) {
        const pc = w.base.clone().addScaledVector(w.along, t).addScaledVector(inward, 0.08);
        shelfNodes.push(
          <Curtain key={`cur${wi}${sgn}`} position={[pc.x, 0, pc.z]} rotationY={w.rotY} height={CEILING} />
        );
      } else {
        const p = w.base.clone().addScaledVector(w.along, t).addScaledVector(inward, 0.4);
        shelfNodes.push(
          <GltfFurniture
            key={`bs${wi}${sgn}`}
            url={BOOKSHELF_MODELS[(wi + si) % BOOKSHELF_MODELS.length]}
            position={[p.x, 0, p.z]}
            rotationY={w.rotY}
            maxW={shelfMaxW}
            maxH={shelfMaxH}
            maxD={0.55}
          />
        );
      }
    });
  });

  // wall sconces at the midpoints between adjacent paintings on each wall
  const byWall = new Map<number, Slot[]>();
  for (const s of slots) {
    const k = Math.round(s.rotationY * 100);
    const arr = byWall.get(k);
    if (arr) arr.push(s);
    else byWall.set(k, [s]);
  }
  const sconces: { pos: [number, number, number]; rotY: number }[] = [];
  byWall.forEach((arr) => {
    const horiz = Math.abs((((arr[0].rotationY % Math.PI) + Math.PI) % Math.PI)) < 0.1;
    arr.sort((a, b) => (horiz ? a.position[0] - b.position[0] : a.position[2] - b.position[2]));
    for (let i = 0; i < arr.length - 1; i++) {
      const a = arr[i].position;
      const b = arr[i + 1].position;
      sconces.push({ pos: [(a[0] + b[0]) / 2, 1.78, (a[2] + b[2]) / 2], rotY: arr[i].rotationY });
    }
  });

  return (
    <group>
      {/* warm fill so the corner furniture reads without killing the mood:
          a low hemisphere lift + four warm washes over the bookshelf corners */}
      <hemisphereLight intensity={0.16} color="#6a4f33" groundColor="#1a1108" />
      {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz], i) => (
        <pointLight
          key={`fill${i}`}
          position={[sx * (half - 1.3), 2.7, sz * (half - 1.3)]}
          color="#ffb86a"
          intensity={9}
          distance={half + 2.5}
          decay={1.7}
        />
      ))}
      <Suspense fallback={null}>{shelfNodes}</Suspense>
      {sconces.map((sc, i) => (
        <WallSconce key={`sc${i}`} position={sc.pos} rotationY={sc.rotY} />
      ))}

      {/* centrepiece: rug + the GLB roll-top desk (lamps + chair are part of
          the model). Two warm flicker lights give the lamps real glow. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0.1]}>
        <planeGeometry args={[Math.min(6.5, size * 0.5), Math.min(4.4, size * 0.34)]} />
        <meshStandardMaterial map={rugTex} roughness={0.92} />
      </mesh>
      <Suspense fallback={null}>
        <GltfFurniture
          url="/models/desk/antique_wooden_desk_with_props.glb"
          position={[0, 0, 0]}
          rotationY={Math.PI}
          maxW={3}
          maxH={1.4}
          maxD={3}
        />
      </Suspense>
      <FlickerLight position={[-0.4, 1.0, -0.1]} color="#7fffb0" intensity={2.2} distance={4.5} />
      <FlickerLight position={[0.4, 1.0, -0.1]} color="#7fffb0" intensity={2.2} distance={4.5} />

      <Chandelier y={CEILING} />

      {/* corner details */}
      <Globe position={[half - 1.5, 0, -half + 1.5]} />
      <BookStack position={[-half + 1.4, 0, half - 1.5]} rotationY={0.4} />
      <BookStack position={[half - 1.6, 0, half - 1.7]} rotationY={-0.6} />
    </group>
  );
}

/** A small candle-chandelier that hangs in front of a painting (baroque).
 *  Emissive flames only — no dynamic light — so it's perf-neutral; the
 *  painting's existing spotlight still does the actual lighting. */
function MiniChandelier() {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (ref.current) ref.current.rotation.z = Math.sin(s.clock.elapsedTime * 0.6) * 0.02;
  });
  const iron = <meshStandardMaterial color="#241a0e" metalness={0.85} roughness={0.45} />;
  const R = 0.17;
  return (
    <group ref={ref}>
      <mesh position={[0, -0.18, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.36, 6]} />
        {iron}
      </mesh>
      <mesh position={[0, -0.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[R, 0.018, 8, 22]} />
        {iron}
      </mesh>
      <mesh position={[0, -0.42, 0]}>
        <coneGeometry args={[0.05, 0.1, 8]} />
        {iron}
      </mesh>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * R, -0.38, Math.sin(a) * R]}>
            <mesh position={[0, 0.05, 0]}>
              <cylinderGeometry args={[0.016, 0.016, 0.1, 8]} />
              <meshStandardMaterial color="#e6d9b0" roughness={0.7} />
            </mesh>
            <mesh position={[0, 0.13, 0]}>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshStandardMaterial color="#fff0b0" emissive="#ffce80" emissiveIntensity={1.8} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function HungPainting({
  slot,
  lightColor,
  spotIntensity,
  emissiveIntensity,
  registerLight,
  onInspect,
  fixture = "track",
}: {
  slot: Slot;
  lightColor: string;
  spotIntensity: number;
  emissiveIntensity: number;
  registerLight: (l: THREE.SpotLight, pos: THREE.Vector3) => void;
  onInspect: (p: Painting) => void;
  fixture?: "track" | "chandelier";
}) {
  const { painting, width: w, height: h } = slot;
  const tex = useSafeTexture(painting.imageMediumUrl);
  const spotRef = useRef<THREE.SpotLight>(null);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0, 0);
    return o;
  }, []);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    if (spotRef.current) {
      spotRef.current.target = target;
      registerLight(
        spotRef.current,
        new THREE.Vector3(...slot.position)
      );
    }
  }, [registerLight, slot.position, target]);

  const F = 0.07; // frame bar thickness
  return (
    <group position={slot.position} rotation={[0, slot.rotationY, 0]}>
      {/* frame */}
      <mesh position={[0, h / 2 + F / 2, 0.035]} castShadow>
        <boxGeometry args={[w + F * 2, F, 0.09]} />
        <FrameMaterial />
      </mesh>
      <mesh position={[0, -h / 2 - F / 2, 0.035]} castShadow>
        <boxGeometry args={[w + F * 2, F, 0.09]} />
        <FrameMaterial />
      </mesh>
      <mesh position={[-w / 2 - F / 2, 0, 0.035]} castShadow>
        <boxGeometry args={[F, h, 0.09]} />
        <FrameMaterial />
      </mesh>
      <mesh position={[w / 2 + F / 2, 0, 0.035]} castShadow>
        <boxGeometry args={[F, h, 0.09]} />
        <FrameMaterial />
      </mesh>
      {/* canvas */}
      <mesh
        position={[0, 0, 0.04]}
        onClick={(e) => {
          e.stopPropagation();
          onInspect(painting);
        }}
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
      >
        <planeGeometry args={[w, h]} />
        {tex ? (
          // key forces a fresh material once the texture arrives — reusing
          // the no-map material leaves the shader compiled without a map
          <meshStandardMaterial
            key="tex"
            map={tex}
            roughness={0.82}
            metalness={0}
            emissive="#ffffff"
            emissiveMap={tex}
            emissiveIntensity={emissiveIntensity}
          />
        ) : (
          <meshStandardMaterial key="plain" color="#181715" roughness={0.95} />
        )}
      </mesh>
      {/* hover halo */}
      {hover && (
        <mesh position={[0, 0, 0.02]}>
          <planeGeometry args={[w + 0.3, h + 0.3]} />
          <meshBasicMaterial color="#c9a96a" transparent opacity={0.08} />
        </mesh>
      )}
      {/* label plate */}
      <group position={[w / 2 + 0.42, -h / 2 + 0.18, 0.03]}>
        <mesh>
          <planeGeometry args={[0.62, 0.22]} />
          <meshStandardMaterial color="#26241f" roughness={0.6} />
        </mesh>
        <Text
          position={[0, 0.035, 0.005]}
          fontSize={0.045}
          maxWidth={0.55}
          color="#d9d4c8"
          anchorX="center"
          anchorY="middle"
          textAlign="center"
        >
          {painting.title.length > 40 ? painting.title.slice(0, 38) + "…" : painting.title}
        </Text>
        <Text
          position={[0, -0.055, 0.005]}
          fontSize={0.035}
          color="#9a8d6d"
          anchorX="center"
          anchorY="middle"
        >
          {painting.year ?? ""}
        </Text>
      </group>
      {/* light fixture (hanging candle-chandelier for baroque, track light
          elsewhere) + the spotlight that actually lights the canvas */}
      {fixture === "chandelier" ? (
        <group position={[0, CEILING - HANG_CENTER, 1.2]}>
          <MiniChandelier />
        </group>
      ) : (
        <mesh position={[0, CEILING - HANG_CENTER - 0.25, 1.5]} rotation={[Math.PI / 4, 0, 0]}>
          <cylinderGeometry args={[0.05, 0.075, 0.22, 16]} />
          <meshStandardMaterial color="#111114" metalness={0.8} roughness={0.4} />
        </mesh>
      )}
      <spotLight
        ref={spotRef}
        position={[0, CEILING - HANG_CENTER - 0.3, 1.55]}
        angle={Math.atan2(Math.max(w, h) * 0.78, 2.6)}
        penumbra={0.55}
        intensity={spotIntensity}
        distance={11}
        decay={1.6}
        color={lightColor}
        castShadow
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-bias={-0.0004}
      />
      <primitive object={target} position={[0, 0, 0.1]} />
    </group>
  );
}

function Room({
  size,
  theme,
  paneled = false,
  showBenches = true,
}: {
  size: number;
  theme: RoomTheme;
  paneled?: boolean;
  showBenches?: boolean;
}) {
  const half = size / 2;
  const floorTex = useFloorTexture(theme, size);
  const wallTex = useWoodPanelTexture(paneled, size);
  const wallMat = (
    <meshStandardMaterial
      color={paneled ? "#ffffff" : theme.wall}
      map={wallTex ?? undefined}
      roughness={paneled ? 0.82 : 0.92}
      metalness={paneled ? 0.05 : 0.02}
    />
  );
  return (
    <group>
      {/* floor — the baroque library uses a plain (cheaper) worn-wood floor:
          the reflection pass is the single most expensive thing in the scene
          and it's hidden under the rug + furniture anyway */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[size, size]} />
        {paneled ? (
          <meshStandardMaterial map={floorTex} color="#ffffff" roughness={0.84} metalness={0.04} />
        ) : (
          <MeshReflectorMaterial
            blur={[220, 70]}
            resolution={512}
            mixBlur={0.9}
            mixStrength={1.4}
            roughness={0.5}
            depthScale={1.2}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.4}
            map={floorTex}
            color="#ffffff"
            metalness={0.12}
          />
        )}
      </mesh>
      {/* ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, CEILING, 0]}>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color={theme.ceiling} roughness={0.95} />
      </mesh>
      {/* walls */}
      <mesh position={[0, CEILING / 2, -half]} receiveShadow>
        <boxGeometry args={[size, CEILING, 0.2]} />
        {wallMat}
      </mesh>
      <mesh position={[0, CEILING / 2, half]} receiveShadow>
        <boxGeometry args={[size, CEILING, 0.2]} />
        {wallMat}
      </mesh>
      <mesh position={[-half, CEILING / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <boxGeometry args={[size, CEILING, 0.2]} />
        {wallMat}
      </mesh>
      <mesh position={[half, CEILING / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <boxGeometry args={[size, CEILING, 0.2]} />
        {wallMat}
      </mesh>
      {/* baseboards + cornices */}
      {([
        [0, -half + 0.16, 0],
        [0, half - 0.16, 0],
        [-half + 0.16, 0, Math.PI / 2],
        [half - 0.16, 0, Math.PI / 2],
      ] as const).map(([x, z, ry], i) => (
        <group key={i}>
          <mesh position={[x, 0.08, z]} rotation={[0, ry, 0]}>
            <boxGeometry args={[size, 0.16, 0.07]} />
            <meshStandardMaterial color={theme.trim} roughness={0.5} metalness={0.12} />
          </mesh>
          <mesh position={[x, CEILING - 0.11, z]} rotation={[0, ry, 0]}>
            <boxGeometry args={[size, 0.22, 0.09]} />
            <meshStandardMaterial color={theme.trim} roughness={0.5} metalness={0.12} />
          </mesh>
        </group>
      ))}
      {/* era columns */}
      {theme.columns &&
        ([
          [-half + 1.5, -half + 1.5],
          [half - 1.5, -half + 1.5],
          [-half + 1.5, half - 1.5],
          [half - 1.5, half - 1.5],
        ] as const).map(([x, z], i) => (
          <Column key={i} theme={theme} position={[x, 0, z]} />
        ))}
      {showBenches && <Bench theme={theme} position={[0, 0, 0]} />}
      {showBenches && size > 18 && (
        <>
          <Bench theme={theme} position={[0, 0, -size / 4]} rotationY={Math.PI / 2} />
          <Bench theme={theme} position={[0, 0, size / 4]} rotationY={Math.PI / 2} />
        </>
      )}
    </group>
  );
}

function Player({
  size,
  enabled,
  moveRef,
  bounds,
}: {
  size: number;
  enabled: boolean;
  moveRef?: React.MutableRefObject<{ x: number; y: number }>;
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
}) {
  const { camera } = useThree();
  const keys = useRef<Record<string, boolean>>({});
  const vel = useRef(new THREE.Vector3());

  useEffect(() => {
    const down = (e: KeyboardEvent) => (keys.current[e.code] = true);
    const up = (e: KeyboardEvent) => (keys.current[e.code] = false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useFrame((_, dt) => {
    if (!enabled) return;
    const k = keys.current;
    const speed = k["ShiftLeft"] || k["ShiftRight"] ? 5.2 : 2.9;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));

    const wish = new THREE.Vector3();
    if (k["KeyW"] || k["ArrowUp"]) wish.add(fwd);
    if (k["KeyS"] || k["ArrowDown"]) wish.sub(fwd);
    if (k["KeyD"] || k["ArrowRight"]) wish.add(right);
    if (k["KeyA"] || k["ArrowLeft"]) wish.sub(right);

    // touch joystick: x = strafe, y = forward (already normalized -1..1)
    const m = moveRef?.current;
    if (m && (m.x !== 0 || m.y !== 0)) {
      wish.addScaledVector(fwd, m.y);
      wish.addScaledVector(right, m.x);
    }

    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speed);

    vel.current.lerp(wish, 1 - Math.exp(-dt * 10));
    camera.position.addScaledVector(vel.current, dt);

    camera.position.y = EYE;

    if (bounds) {
      // rectangular aisle inside a loaded room model
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, bounds.minX, bounds.maxX);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, bounds.minZ, bounds.maxZ);
    } else {
      const lim = size / 2 - 0.85;
      camera.position.x = THREE.MathUtils.clamp(camera.position.x, -lim, lim);
      camera.position.z = THREE.MathUtils.clamp(camera.position.z, -lim, lim);

      // bench collision (axis-aligned box around origin)
      const bx = 1.45, bz = 0.65;
      const p = camera.position;
      if (Math.abs(p.x) < bx && Math.abs(p.z) < bz) {
        if (Math.abs(p.x) / bx > Math.abs(p.z) / bz) p.x = Math.sign(p.x) * bx;
        else p.z = Math.sign(p.z) * bz;
      }
    }
  });

  return null;
}

/** Only the few spotlights nearest the camera cast shadows. */
function ShadowBudget({ lights }: { lights: React.MutableRefObject<{ light: THREE.SpotLight; pos: THREE.Vector3 }[]> }) {
  const { camera } = useThree();
  const frame = useRef(0);
  useFrame(() => {
    if (frame.current++ % 20 !== 0) return;
    const sorted = [...lights.current].sort(
      (a, b) => a.pos.distanceToSquared(camera.position) - b.pos.distanceToSquared(camera.position)
    );
    sorted.forEach((entry, i) => {
      entry.light.castShadow = i < 4;
    });
  });
  return null;
}

/** Drag-anywhere-to-look for touch devices (replaces PointerLockControls).
 *  Sets `dragRef` true once a drag exceeds a small threshold so a painting
 *  tap isn't mistaken for the end of a look-drag. */
function TouchLook({
  enabled,
  dragRef,
}: {
  enabled: boolean;
  dragRef: React.MutableRefObject<boolean>;
}) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const euler = new THREE.Euler(0, 0, 0, "YXZ");
    euler.setFromQuaternion(camera.quaternion);
    let id: number | null = null;
    let lastX = 0;
    let lastY = 0;
    let moved = 0;

    const onStart = (e: TouchEvent) => {
      if (!enabled || e.changedTouches.length === 0) return;
      const t = e.changedTouches[0];
      id = t.identifier;
      lastX = t.clientX;
      lastY = t.clientY;
      moved = 0;
      dragRef.current = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!enabled || id === null) return;
      const t = Array.from(e.touches).find((x) => x.identifier === id);
      if (!t) return;
      const dx = t.clientX - lastX;
      const dy = t.clientY - lastY;
      lastX = t.clientX;
      lastY = t.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 8) dragRef.current = true;
      euler.y -= dx * 0.005;
      euler.x -= dy * 0.005;
      euler.x = THREE.MathUtils.clamp(euler.x, -Math.PI / 2 + 0.05, Math.PI / 2 - 0.05);
      camera.quaternion.setFromEuler(euler);
    };
    const onEnd = (e: TouchEvent) => {
      if (Array.from(e.touches).some((x) => x.identifier === id)) return;
      id = null;
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [camera, gl, enabled, dragRef]);
  return null;
}

/** On-screen movement joystick (bottom-right) for touch devices. Writes a
 *  normalized {x,y} into `moveRef` that the Player reads each frame. */
function Joystick({
  moveRef,
}: {
  moveRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const baseRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const touchId = useRef<number | null>(null);

  const update = (cx: number, cy: number) => {
    const b = baseRef.current!.getBoundingClientRect();
    const ox = b.left + b.width / 2;
    const oy = b.top + b.height / 2;
    let dx = cx - ox;
    let dy = cy - oy;
    const R = b.width / 2;
    const dist = Math.hypot(dx, dy);
    if (dist > R) {
      dx = (dx / dist) * R;
      dy = (dy / dist) * R;
    }
    setKnob({ x: dx, y: dy });
    moveRef.current.x = dx / R;
    moveRef.current.y = -dy / R; // pushing up walks forward
  };

  const reset = () => {
    setKnob({ x: 0, y: 0 });
    moveRef.current.x = 0;
    moveRef.current.y = 0;
    touchId.current = null;
  };

  const onStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    touchId.current = t.identifier;
    update(t.clientX, t.clientY);
  };
  const onMove = (e: React.TouchEvent) => {
    const t = Array.from(e.changedTouches).find(
      (x) => x.identifier === touchId.current
    );
    if (!t) return;
    update(t.clientX, t.clientY);
  };
  const onEnd = (e: React.TouchEvent) => {
    if (Array.from(e.touches).some((x) => x.identifier === touchId.current)) return;
    reset();
  };

  return (
    <div
      ref={baseRef}
      className="joystick"
      onTouchStart={onStart}
      onTouchMove={onMove}
      onTouchEnd={onEnd}
      onTouchCancel={onEnd}
    >
      <div className="joystick-ring" />
      <div
        className="joystick-knob"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}

/* Dev placement probe (enable with ?debug=1): aim the crosshair at anything
 * and press M to capture its exact world coordinate. Removes the guesswork of
 * positioning GLB props — you read the real coordinate instead of estimating. */
function PlacementProbe({
  posRef,
  hitRef,
  onMark,
}: {
  posRef: React.RefObject<HTMLDivElement | null>;
  hitRef: React.RefObject<HTMLDivElement | null>;
  onMark: (p: [number, number, number], obj: string) => void;
}) {
  const { camera, scene } = useThree();
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const frame = useRef(0);

  const probe = useCallback(() => {
    ray.setFromCamera(new THREE.Vector2(0, 0), camera); // crosshair = screen centre
    const hits = ray.intersectObjects(scene.children, true);
    return hits.find((h) => (h.object as THREE.Mesh).isMesh && h.object.visible) ?? null;
  }, [ray, camera, scene]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyM") return;
      const hit = probe();
      if (!hit) return;
      const p: [number, number, number] = [
        +hit.point.x.toFixed(2),
        +hit.point.y.toFixed(2),
        +hit.point.z.toFixed(2),
      ];
      onMark(p, hit.object.name || hit.object.type);
      console.log("MARK", JSON.stringify(p), hit.object.name);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [probe, onMark]);

  useFrame(() => {
    if (frame.current++ % 8 !== 0) return; // throttle the raycast against the room mesh
    if (posRef.current) {
      const p = camera.position;
      posRef.current.textContent = `you  [${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}]`;
    }
    if (hitRef.current) {
      const hit = probe();
      hitRef.current.textContent = hit
        ? `aim  [${hit.point.x.toFixed(2)}, ${hit.point.y.toFixed(2)}, ${hit.point.z.toFixed(2)}]  ${hit.distance.toFixed(1)}m`
        : "aim  —";
    }
  });
  return null;
}

/** Editor fly-cam: WASD/QE to fly, hold RIGHT mouse to look. Leaves the left
 *  button free for the drag gizmos. Used in ?debug edit mode. */
function EditorFly({ enabled }: { enabled: boolean }) {
  const { camera, gl } = useThree();
  const keys = useRef<Record<string, boolean>>({});
  const look = useRef({ active: false, x: 0, y: 0 });
  const euler = useRef(new THREE.Euler(0, 0, 0, "YXZ"));

  useEffect(() => {
    if (!enabled) return;
    euler.current.setFromQuaternion(camera.quaternion);
    const el = gl.domElement;
    const down = (e: KeyboardEvent) => (keys.current[e.code] = true);
    const up = (e: KeyboardEvent) => (keys.current[e.code] = false);
    const ctx = (e: Event) => e.preventDefault();
    const pDown = (e: PointerEvent) => {
      if (e.button === 2) look.current = { active: true, x: e.clientX, y: e.clientY };
    };
    const pUp = (e: PointerEvent) => {
      if (e.button === 2) look.current.active = false;
    };
    const pMove = (e: PointerEvent) => {
      if (!look.current.active) return;
      const dx = e.clientX - look.current.x;
      const dy = e.clientY - look.current.y;
      look.current.x = e.clientX;
      look.current.y = e.clientY;
      euler.current.y -= dx * 0.004;
      euler.current.x = THREE.MathUtils.clamp(euler.current.x - dy * 0.004, -Math.PI / 2 + 0.05, Math.PI / 2 - 0.05);
      camera.quaternion.setFromEuler(euler.current);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    el.addEventListener("contextmenu", ctx);
    el.addEventListener("pointerdown", pDown);
    window.addEventListener("pointerup", pUp);
    window.addEventListener("pointermove", pMove);
    return () => {
      keys.current = {};
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      el.removeEventListener("contextmenu", ctx);
      el.removeEventListener("pointerdown", pDown);
      window.removeEventListener("pointerup", pUp);
      window.removeEventListener("pointermove", pMove);
    };
  }, [enabled, camera, gl]);

  useFrame((_, dt) => {
    if (!enabled) return;
    const k = keys.current;
    const speed = k["ShiftLeft"] || k["ShiftRight"] ? 8 : 3.5;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const move = new THREE.Vector3();
    if (k["KeyW"]) move.add(fwd);
    if (k["KeyS"]) move.sub(fwd);
    if (k["KeyD"]) move.add(right);
    if (k["KeyA"]) move.sub(right);
    if (k["KeyE"] || k["Space"]) move.y += 1;
    if (k["KeyQ"]) move.y -= 1;
    if (move.lengthSq() > 0) camera.position.addScaledVector(move.normalize(), speed * dt);
  });
  return null;
}

export default function Museum({
  artist,
  period,
  paintings,
}: {
  artist: Artist;
  period: Period;
  paintings: Painting[];
}) {
  const { size, slots } = useMemo(() => layoutRoom(paintings), [paintings]);
  const theme = useMemo(() => themeFor(period.slug), [period.slug]);
  const isTouch = useIsTouch();
  const [lightMode, setLightMode] = useState<LightMode>(
    period.slug === "baroque" ? "mysterious" : "normal"
  );
  const [locked, setLocked] = useState(false);
  const [entered, setEntered] = useState(false); // touch equivalent of pointer-lock
  const [inspecting, setInspecting] = useState<Painting | null>(null);
  const controlsRef = useRef<PLCImpl | null>(null);
  const inspectRef = useRef<HTMLDivElement>(null);
  const lights = useRef<{ light: THREE.SpotLight; pos: THREE.Vector3 }[]>([]);
  const moveRef = useRef({ x: 0, y: 0 });
  const lookDragRef = useRef(false);

  // dev placement probe (?debug=1)
  const [debug, setDebug] = useState(false);
  useEffect(() => {
    setDebug(new URLSearchParams(location.search).has("debug"));
  }, []);
  const posRef = useRef<HTMLDivElement>(null);
  const hitRef = useRef<HTMLDivElement>(null);
  const [marks, setMarks] = useState<{ p: [number, number, number]; obj: string }[]>([]);
  const onMark = useCallback(
    (p: [number, number, number], obj: string) => setMarks((m) => [...m, { p, obj }]),
    []
  );
  // drag-to-place editor (debug only)
  const [editMode, setEditMode] = useState(false);
  const [editPositions, setEditPositions] = useState<[number, number, number][]>([]);
  const onMove = useCallback(
    (i: number, p: [number, number, number]) =>
      setEditPositions((prev) => {
        const next = prev.length ? [...prev] : RM_CANDLE_SPOTS.map((q) => [...q] as [number, number, number]);
        next[i] = p;
        return next;
      }),
    []
  );

  // active = "the player is walking the gallery" (pointer-locked on desktop,
  // tapped-to-enter on touch)
  const active = isTouch ? entered : locked;

  const registerLight = useCallback((light: THREE.SpotLight, pos: THREE.Vector3) => {
    if (!lights.current.some((e) => e.light === light)) {
      lights.current.push({ light, pos });
    }
  }, []);

  const onInspect = useCallback((p: Painting) => {
    // ignore the tap that ends a look-drag on touch
    if (lookDragRef.current) return;
    setInspecting(p);
    controlsRef.current?.unlock();
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem(LIGHT_STORAGE_KEY);
    if (saved && (LIGHT_MODES as readonly string[]).includes(saved)) {
      setLightMode(saved as LightMode);
    }
  }, []);

  const changeLight = useCallback((m: LightMode) => {
    setLightMode(m);
    localStorage.setItem(LIGHT_STORAGE_KEY, m);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyL") return;
      setLightMode((cur) => {
        const next = LIGHT_MODES[(LIGHT_MODES.indexOf(cur) + 1) % LIGHT_MODES.length];
        localStorage.setItem(LIGHT_STORAGE_KEY, next);
        return next;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const preset = LIGHT_PRESETS[lightMode];
  const lightColor = preset.daylight ? "#ffffff" : theme.lightColor;
  // Renaissance uses a whole GLB room + easels instead of the procedural room
  // a Blender-authored room (named empties) takes precedence if registered
  const blenderRoomUrl = BLENDER_ROOMS[period.slug];
  // both room-model paths share the same camera/bounds/light handling
  const useRoomModel = period.slug === "renaissance" || !!blenderRoomUrl;

  useEffect(() => {
    if (inspecting && inspectRef.current) {
      gsap.fromTo(
        inspectRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: "power2.out" }
      );
    }
  }, [inspecting]);

  const showIntro = !active && !inspecting && !editMode;

  return (
    <main style={{ position: "fixed", inset: 0 }}>
      <Canvas
        shadows={{ type: THREE.PCFSoftShadowMap }}
        camera={{ position: useRoomModel ? [0, EYE, 1.6] : [0, EYE, size / 2 - 2.5], fov: 70 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.5;
        }}
      >
        <color attach="background" args={[preset.bg]} />
        {period.slug === "baroque" && (
          <fog attach="fog" args={["#0b0805", 7, Math.max(26, size * 1.5)]} />
        )}
        <ambientLight intensity={preset.ambient} color="#dde0ea" />
        <hemisphereLight intensity={preset.hemi} color="#6a6874" groundColor="#3a3228" />
        {!useRoomModel && (
          <pointLight position={[0, CEILING - 0.8, 0]} intensity={preset.point} distance={28} decay={1.8} color={lightColor} />
        )}
        <ExposureController exposure={preset.exposure} />
        {blenderRoomUrl ? (
          <Suspense fallback={null}>
            <BlenderRoomGallery
              url={blenderRoomUrl}
              paintings={paintings}
              preset={preset}
              onInspect={onInspect}
            />
          </Suspense>
        ) : useRoomModel ? (
          <Suspense fallback={null}>
            <RoomModelGallery
              paintings={paintings}
              preset={preset}
              onInspect={onInspect}
              edit={editMode ? { onMove } : null}
            />
          </Suspense>
        ) : (
          <>
            <Room
              size={size}
              theme={theme}
              paneled={period.slug === "baroque"}
              showBenches={period.slug !== "baroque"}
            />
            {period.slug === "baroque" && (
              <BaroqueScenery size={size} slots={slots} theme={theme} />
            )}
            {slots.map((s) => (
              <HungPainting
                key={s.painting.id}
                slot={s}
                lightColor={lightColor}
                spotIntensity={preset.spot}
                emissiveIntensity={preset.emissive}
                registerLight={registerLight}
                onInspect={onInspect}
                fixture={period.slug === "baroque" ? "chandelier" : "track"}
              />
            ))}
          </>
        )}
        <Player
          size={size}
          enabled={active && !inspecting && !editMode}
          moveRef={isTouch ? moveRef : undefined}
          bounds={useRoomModel ? RM_BOUNDS : undefined}
        />
        <ShadowBudget lights={lights} />
        {debug && (
          <>
            <axesHelper args={[3]} />
            <gridHelper args={[24, 24, "#6a6a6a", "#262626"]} position={[0, 0.02, 0]} />
            <PlacementProbe posRef={posRef} hitRef={hitRef} onMark={onMark} />
          </>
        )}
        {editMode ? (
          // fly around (WASD + right-mouse look); left button free for gizmos
          <EditorFly enabled={editMode} />
        ) : isTouch ? (
          <TouchLook enabled={entered && !inspecting} dragRef={lookDragRef} />
        ) : (
          <PointerLockControls
            ref={controlsRef as any}
            onLock={() => setLocked(true)}
            onUnlock={() => setLocked(false)}
            selector="#enter-museum"
          />
        )}
        {/* Cinematic pass for the baroque library — desktop only (it is GPU
            heavy and the mobile build is deliberately lighter). N8AO grimes the
            corners, Bloom makes the candle/lamp flames glow, vignette + grain
            give the horror-film mood. */}
        {period.slug === "baroque" && !isTouch && (
          <EffectComposer multisampling={2}>
            <N8AO halfRes quality="performance" aoRadius={1.1} distanceFalloff={1} intensity={2.4} />
            <Bloom
              intensity={0.9}
              luminanceThreshold={0.7}
              luminanceSmoothing={0.25}
              mipmapBlur
            />
            <Vignette offset={0.28} darkness={0.78} />
            <Noise opacity={0.035} premultiply />
          </EffectComposer>
        )}
      </Canvas>

      {active && !inspecting && !isTouch && <div className="crosshair" />}

      {debug && (
        <div
          style={{
            position: "fixed",
            top: "3vh",
            left: "3vw",
            zIndex: 45,
            background: "rgba(8,8,10,0.82)",
            color: "#bfe3ff",
            font: "12px ui-monospace, SFMono-Regular, Menlo, monospace",
            padding: "10px 12px",
            borderRadius: 6,
            border: "1px solid rgba(255,255,255,0.12)",
            pointerEvents: "auto",
            maxWidth: 320,
          }}
        >
          <div ref={posRef}>you  —</div>
          <div ref={hitRef} style={{ color: "#ffd9a0" }}>aim  —</div>
          <div style={{ opacity: 0.65, margin: "6px 0" }}>
            enter gallery · aim crosshair · press M to mark
          </div>
          {marks.length > 0 && (
            <>
              <div style={{ maxHeight: 150, overflowY: "auto", lineHeight: 1.6 }}>
                {marks.map((m, i) => (
                  <div key={i}>
                    [{m.p.join(", ")}] <span style={{ opacity: 0.5 }}>{m.obj}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => navigator.clipboard?.writeText(JSON.stringify(marks.map((m) => m.p)))}
                style={{ marginTop: 8, cursor: "pointer" }}
              >
                copy {marks.length}
              </button>
              <button onClick={() => setMarks([])} style={{ marginLeft: 6, cursor: "pointer" }}>
                clear
              </button>
            </>
          )}

          {useRoomModel && (
            <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.12)" }}>
              <button
                onClick={() => setEditMode((v) => !v)}
                style={{ cursor: "pointer", color: editMode ? "#9effa0" : undefined }}
              >
                {editMode ? "✓ editing — exit" : "✎ drag-to-place candles"}
              </button>
              {editMode && (
                <>
                  <div style={{ opacity: 0.65, margin: "6px 0" }}>
                    WASD/QE fly · hold right-mouse to look · drag gizmos
                  </div>
                  <div style={{ maxHeight: 150, overflowY: "auto", lineHeight: 1.6 }}>
                    {(editPositions.length ? editPositions : RM_CANDLE_SPOTS).map((p, i) => (
                      <div key={i}>[{p.join(", ")}]</div>
                    ))}
                  </div>
                  <button
                    onClick={() =>
                      navigator.clipboard?.writeText(
                        JSON.stringify(editPositions.length ? editPositions : RM_CANDLE_SPOTS)
                      )
                    }
                    style={{ marginTop: 8, cursor: "pointer" }}
                  >
                    copy layout
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {isTouch && entered && !inspecting && (
        <Joystick moveRef={moveRef} />
      )}

      {isTouch && entered && !inspecting && (
        <a
          href="/timeline"
          className="btn hud"
          style={{ top: "3vh", left: "3vw", padding: "0.5rem 1rem" }}
        >
          ← Timeline
        </a>
      )}

      {!inspecting && (
        <div className="light-switch">
          <span className="light-switch-label">Lighting</span>
          {LIGHT_MODES.map((m) => (
            <button
              key={m}
              className={`light-btn${lightMode === m ? " active" : ""}`}
              onClick={() => changeLight(m)}
            >
              {m}
            </button>
          ))}
        </div>
      )}

      {showIntro && (
        <div
          className="museum-intro"
          id="enter-museum"
          onClick={isTouch ? () => setEntered(true) : undefined}
        >
          <p style={{ letterSpacing: "0.45em", fontSize: "0.7rem", color: "var(--gold)", textTransform: "uppercase" }}>
            {period.name} · {period.startYear}–{period.endYear}
          </p>
          <h1 className="font-display">The {artist.name} Gallery</h1>
          {isTouch ? (
            <p className="controls-hint">
              Joystick — walk &nbsp;·&nbsp; Drag the screen — look
              <br />
              Tap a painting to step closer &nbsp;·&nbsp; Lighting switch top-right
            </p>
          ) : (
            <p className="controls-hint">
              W A S D — walk &nbsp;·&nbsp; Mouse — look &nbsp;·&nbsp; Shift — stride
              <br />
              Click a painting to step closer &nbsp;·&nbsp; L — lighting &nbsp;·&nbsp; Esc — release the mouse
            </p>
          )}
          <span className="btn">{isTouch ? "Tap to enter" : "Click anywhere to enter"}</span>
          <a
            href="/timeline"
            className="btn"
            style={{ position: "fixed", top: "3vh", left: "3vw" }}
            onClick={(e) => e.stopPropagation()}
          >
            ← Timeline
          </a>
        </div>
      )}

      {inspecting && (
        <div ref={inspectRef} className="inspect">
          <div className="art">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={inspecting.imageLargeUrl}
              alt={inspecting.title}
              loading="eager"
            />
          </div>
          <div className="panel">
            <button
              className="close btn"
              style={{ float: "right", padding: "0.4rem 0.9rem" }}
              onClick={() => setInspecting(null)}
            >
              ✕
            </button>
            <h2 className="font-display">{inspecting.title}</h2>
            <div className="year">
              {artist.name}
              {inspecting.year ? ` · ${inspecting.year}` : ""}
              {inspecting.isFamous ? " · Masterwork" : " · This week's rotation"}
            </div>
            {inspecting.story && (
              <>
                <h3>The story</h3>
                <p>{inspecting.story}</p>
              </>
            )}
            {inspecting.funFact && (
              <>
                <h3>Worth knowing</h3>
                <p>{inspecting.funFact}</p>
              </>
            )}
            {!inspecting.story && (
              <p style={{ marginTop: "1rem" }}>
                One of the works hanging in this week&apos;s rotation of the{" "}
                {artist.name} gallery.
              </p>
            )}
            {inspecting.commonsUrl && (
              <p style={{ marginTop: "1.6rem", fontSize: "0.78rem" }}>
                <a href={inspecting.commonsUrl} target="_blank" rel="noreferrer">
                  Source — Wikimedia Commons ↗
                </a>
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
