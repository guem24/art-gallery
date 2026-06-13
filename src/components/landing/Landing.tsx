"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { MeshReflectorMaterial, Sparkles, Text } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";
import { useIsTouch, useIsLandscape } from "@/lib/useDevice";

/** On phones held upright, ask the visitor to rotate to landscape. */
function RotatePrompt() {
  const isTouch = useIsTouch();
  const landscape = useIsLandscape();
  if (!isTouch || landscape) return null;
  return (
    <div className="rotate-prompt">
      <div className="rotate-icon" />
      <p className="rotate-title font-display">Please hold your phone sideways</p>
      <p className="rotate-sub">The museum is best experienced in landscape</p>
    </div>
  );
}

interface PortalSpec {
  key: string;
  label: string;
  sub: string;
  color: string;
  x: number;
  enabled: boolean;
}

const PORTALS: PortalSpec[] = [
  { key: "history", label: "Art History", sub: "Walk the centuries", color: "#c9a96a", x: -5.4, enabled: true },
  { key: "modern", label: "Modern Art", sub: "Coming soon", color: "#7f8fa6", x: -1.8, enabled: false },
  { key: "urban", label: "Urban Underground", sub: "Coming soon", color: "#6d6875", x: 1.8, enabled: false },
  { key: "surprise", label: "Surprise Me!", sub: "A door at random", color: "#9b5de5", x: 5.4, enabled: true },
];

function Portal({
  spec,
  onEnter,
}: {
  spec: PortalSpec;
  onEnter: (spec: PortalSpec, position: THREE.Vector3) => void;
}) {
  const group = useRef<THREE.Group>(null!);
  const glow = useRef<THREE.MeshStandardMaterial>(null!);
  const [hover, setHover] = useState(false);

  useFrame((state) => {
    const g = group.current;
    const t = state.clock.elapsedTime;
    g.position.y = 2.1 + Math.sin(t * 0.6 + spec.x) * 0.05;
    const targetRotY = hover ? state.pointer.x * 0.18 : 0;
    g.rotation.y += (targetRotY - g.rotation.y) * 0.08;
    const targetIntensity = spec.enabled ? (hover ? 1.6 : 0.55) : 0.12;
    glow.current.emissiveIntensity +=
      (targetIntensity - glow.current.emissiveIntensity) * 0.08;
  });

  const W = 2.5;
  const H = 3.6;
  const frameMat = (
    <meshStandardMaterial
      color={spec.enabled ? "#3a3122" : "#26242a"}
      metalness={0.9}
      roughness={0.35}
    />
  );

  return (
    <group
      ref={group}
      position={[spec.x, 2.1, 0]}
      onPointerOver={() => spec.enabled && setHover(true)}
      onPointerOut={() => setHover(false)}
      onClick={(e) => {
        e.stopPropagation();
        if (spec.enabled) onEnter(spec, group.current.position.clone());
      }}
    >
      {/* frame */}
      <mesh position={[0, H / 2 + 0.06, 0]} castShadow>
        <boxGeometry args={[W + 0.24, 0.12, 0.22]} />
        {frameMat}
      </mesh>
      <mesh position={[0, -H / 2 - 0.06, 0]} castShadow>
        <boxGeometry args={[W + 0.24, 0.12, 0.22]} />
        {frameMat}
      </mesh>
      <mesh position={[-W / 2 - 0.06, 0, 0]} castShadow>
        <boxGeometry args={[0.12, H, 0.22]} />
        {frameMat}
      </mesh>
      <mesh position={[W / 2 + 0.06, 0, 0]} castShadow>
        <boxGeometry args={[0.12, H, 0.22]} />
        {frameMat}
      </mesh>
      {/* portal surface */}
      <mesh>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial
          ref={glow}
          color="#050507"
          emissive={spec.color}
          emissiveIntensity={spec.enabled ? 0.55 : 0.12}
          roughness={1}
        />
      </mesh>
      <Text
        position={[0, 0.25, 0.05]}
        fontSize={0.26}
        maxWidth={W * 0.85}
        textAlign="center"
        color={spec.enabled ? "#e8e4dc" : "#6f6b63"}
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.08}
      >
        {spec.label.toUpperCase()}
      </Text>
      <Text
        position={[0, -0.25, 0.05]}
        fontSize={0.11}
        color={spec.enabled ? spec.color : "#55524c"}
        anchorX="center"
        anchorY="middle"
        letterSpacing={0.3}
      >
        {spec.sub.toUpperCase()}
      </Text>
      {spec.enabled && (
        <pointLight color={spec.color} intensity={hover ? 6 : 2} distance={6} position={[0, 0, 1.2]} />
      )}
    </group>
  );
}

function Scene({ onEnter }: { onEnter: (spec: PortalSpec, pos: THREE.Vector3) => void }) {
  const { camera } = useThree();

  useFrame((state) => {
    if ((camera as any).__locked) return;
    camera.position.x += (state.pointer.x * 0.6 - camera.position.x) * 0.03;
    camera.position.y += (2.2 + state.pointer.y * 0.3 - camera.position.y) * 0.03;
    camera.lookAt(0, 2, 0);
  });

  return (
    <>
      <fog attach="fog" args={["#0a0a0c", 8, 26]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[4, 8, 6]} intensity={0.4} color="#cdbfa3" />
      {PORTALS.map((p) => (
        <Portal key={p.key} spec={p} onEnter={onEnter} />
      ))}
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[60, 60]} />
        <MeshReflectorMaterial
          blur={[400, 100]}
          resolution={1024}
          mixBlur={1}
          mixStrength={12}
          roughness={0.85}
          depthScale={1.1}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#0b0b0e"
          metalness={0.6}
        />
      </mesh>
      <Sparkles count={160} scale={[24, 8, 14]} position={[0, 4, -2]} size={1.6} speed={0.25} color="#c9a96a" />
    </>
  );
}

export default function Landing({ surpriseSlug }: { surpriseSlug: string | null }) {
  const router = useRouter();
  const titleRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    if (!titleRef.current) return;
    const els = titleRef.current.querySelectorAll("[data-anim]");
    gsap.fromTo(
      els,
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 1.4, stagger: 0.18, ease: "power3.out", delay: 0.4 }
    );
  }, []);

  const onEnter = useCallback(
    (spec: PortalSpec, _pos: THREE.Vector3) => {
      if (navigating) return;
      setNavigating(true);
      const dest =
        spec.key === "history"
          ? "/timeline"
          : surpriseSlug
            ? `/museum/${surpriseSlug}`
            : "/timeline";
      gsap.to(veilRef.current, {
        opacity: 1,
        duration: 0.9,
        ease: "power2.inOut",
        onComplete: () => router.push(dest),
      });
      if (titleRef.current)
        gsap.to(titleRef.current, { opacity: 0, y: -20, duration: 0.6, ease: "power2.in" });
    },
    [navigating, router, surpriseSlug]
  );

  return (
    <main style={{ position: "fixed", inset: 0 }}>
      <Canvas
        shadows
        camera={{ position: [0, 2.2, 9], fov: 50 }}
        gl={{ antialias: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.1;
        }}
      >
        <Scene onEnter={onEnter} />
      </Canvas>

      <div
        ref={titleRef}
        style={{
          position: "fixed",
          top: "9vh",
          left: 0,
          right: 0,
          textAlign: "center",
          pointerEvents: "none",
          zIndex: 10,
        }}
      >
        <p
          data-anim
          style={{ letterSpacing: "0.5em", fontSize: "0.7rem", color: "var(--gold)", textTransform: "uppercase" }}
        >
          Enter
        </p>
        <h1
          data-anim
          className="font-display"
          style={{ fontSize: "clamp(2.6rem, 7vw, 5.2rem)", fontWeight: 400, lineHeight: 1.05, margin: "0.5rem 0" }}
        >
          The Infinite Museum
        </h1>
        <p data-anim style={{ color: "var(--ink-dim)", fontSize: "0.95rem", letterSpacing: "0.06em" }}>
          Every painting real. Every story true. Choose a door.
        </p>
      </div>

      <div className="timeline-hint">Tap a door to step through</div>

      <RotatePrompt />

      <div
        ref={veilRef}
        style={{
          position: "fixed",
          inset: 0,
          background: "#050507",
          opacity: 0,
          pointerEvents: navigating ? "auto" : "none",
          zIndex: 50,
        }}
      />
    </main>
  );
}
