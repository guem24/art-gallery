"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import * as THREE from "three";
import type { Painting } from "@/db/queries";
import { useSafeTexture } from "@/lib/useSafeTexture";
import { frameGeometry } from "./frames";
import { LABEL_FONT } from "./parts";
import type { Slot } from "./layout";
import type { FrameSpec } from "./types";

let washTexture: THREE.Texture | null = null;
/** Pool of a picture light: brightest above the canvas, falling off downwards. */
function getWashTexture() {
  if (washTexture) return washTexture;
  const N = 128;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = (x / (N - 1)) * 2 - 1;
      const v = (y / (N - 1)) * 2 - 1; // -1 = top
      const spread = 0.55 + 0.45 * ((v + 1) / 2);
      const across = Math.max(0, 1 - Math.pow(Math.abs(u) / spread, 2));
      const down = THREE.MathUtils.smoothstep(v, -1, -0.55) * (1 - THREE.MathUtils.smoothstep(v, -0.1, 1));
      const a = Math.pow(across, 1.6) * down * 255;
      img.data.set([a, a, a, 255], (y * N + x) * 4);
    }
  ctx.putImageData(img, 0, 0);
  washTexture = new THREE.CanvasTexture(c);
  washTexture.colorSpace = THREE.SRGBColorSpace;
  return washTexture;
}

let blankCanvas: THREE.Texture | null = null;
/** An unlit canvas; being a texture too, it needs no shader of its own. */
function getBlankCanvas() {
  if (blankCanvas) return blankCanvas;
  blankCanvas = new THREE.DataTexture(new Uint8Array([42, 38, 34, 255]), 1, 1);
  blankCanvas.colorSpace = THREE.SRGBColorSpace;
  blankCanvas.needsUpdate = true;
  return blankCanvas;
}

const PLAQUE_W = 0.42;
const PLAQUE_H = 0.2;

export default function HungPainting({
  slot,
  frame,
  wash,
  brightness,
  onSelect,
  onMissing,
}: {
  slot: Slot;
  frame: FrameSpec;
  wash: { color: string; strength: number };
  brightness: number;
  onSelect: (p: Painting) => void;
  /** the image cannot be loaded, now or later */
  onMissing: (p: Painting) => void;
}) {
  const { painting, width: w, height: h } = slot;
  const camera = useThree((s) => s.camera);
  // the works the visitor is closest to load first
  const { tex, failed } = useSafeTexture(painting.imageMediumUrl, painting.imageThumbUrl, () =>
    Math.hypot(camera.position.x - slot.position[0], camera.position.z - slot.position[2])
  );
  useEffect(() => {
    if (failed) onMissing(painting);
  }, [failed, painting, onMissing]);
  const mat = frame.mat ?? 0;
  const geometry = useMemo(() => frameGeometry(w + mat * 2, h + mat * 2, frame), [w, h, mat, frame]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const outer = Math.max(...frame.profile.map(([o]) => o)) + mat;
  const washColor = useMemo(
    () => {
      // blending happens on finished pixels: convert the gain in light into a gain in brightness
      const c = new THREE.Color(wash.color);
      const gain = (v: number) => Math.min(1, Math.pow(1 + v * wash.strength, 1 / 2.2) - 1);
      return c.setRGB(gain(c.r), gain(c.g), gain(c.b), THREE.SRGBColorSpace);
    },
    [wash.color, wash.strength]
  );
  const title = painting.title.length > 58 ? painting.title.slice(0, 56) + "…" : painting.title;

  return (
    <group position={slot.position} rotation={[0, slot.rotationY, 0]}>
      {/* The light on the wall multiplies what is already there, so plaster
          and damask keep their texture. It costs nothing per painting, unlike
          one shadow-casting spotlight each, which overflowed the GPU's
          texture units and made furniture disappear. */}
      <mesh position={[0, 0.2, 0.021]} renderOrder={1}>
        <planeGeometry args={[w + 2, h + 2.2]} />
        <meshBasicMaterial
          map={getWashTexture()}
          color={washColor}
          transparent
          depthWrite={false}
          toneMapped={false}
          fog={false}
          blending={THREE.CustomBlending}
          blendSrc={THREE.DstColorFactor}
          blendDst={THREE.OneFactor}
        />
      </mesh>
      <mesh geometry={geometry} castShadow>
        <meshStandardMaterial color={frame.color} metalness={frame.metal ?? 0} roughness={frame.rough ?? 0.5} side={THREE.DoubleSide} />
      </mesh>
      {mat > 0 && (
        <mesh position={[0, 0, 0.018]}>
          <planeGeometry args={[w + mat * 2, h + mat * 2]} />
          <meshStandardMaterial color="#f3efe6" roughness={0.95} />
        </mesh>
      )}
      <mesh
        position={[0, 0, 0.024]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(painting);
        }}
      >
        <planeGeometry args={[w, h]} />
        {/* the image is emitted unchanged so colours stay true to the
            original; the black base only adds a hint of varnish */}
        <meshStandardMaterial color="#000000" emissive="#ffffff" emissiveMap={tex ?? getBlankCanvas()} emissiveIntensity={brightness} roughness={0.5} envMapIntensity={0.35} />
      </mesh>
      <group position={[w / 2 + outer + PLAQUE_W / 2 + 0.12, -Math.min(h / 2, 0.45) + PLAQUE_H / 2, 0.012]}>
        <mesh>
          <boxGeometry args={[PLAQUE_W, PLAQUE_H, 0.016]} />
          <meshStandardMaterial color="#f1ece0" roughness={0.75} />
        </mesh>
        <Suspense fallback={null}>
          <Text font={LABEL_FONT} position={[-PLAQUE_W / 2 + 0.025, PLAQUE_H / 2 - 0.025, 0.01]} fontSize={0.026} maxWidth={PLAQUE_W - 0.05} color="#1d1a16" anchorX="left" anchorY="top" lineHeight={1.2}>
            {title}
          </Text>
          <Text font={LABEL_FONT} position={[-PLAQUE_W / 2 + 0.025, -PLAQUE_H / 2 + 0.022, 0.01]} fontSize={0.019} color="#6d6353" anchorX="left" anchorY="bottom">
            {painting.year ?? "Date unknown"}
          </Text>
        </Suspense>
      </group>
    </group>
  );
}
