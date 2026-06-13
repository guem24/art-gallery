"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Sparkles, Text } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";
import type { PeriodWithArtists, Artist } from "@/db/queries";
import { useSafeTexture } from "@/lib/useSafeTexture";

const YEAR0 = 1080;
const SCALE = 0.065; // world units per year
const Z_FAR = 42;
const Z_NEAR = 2.2;
const ARTIST_REVEAL_Z = 14;

const yearToX = (y: number) => (y - YEAR0) * SCALE;

interface CamTarget {
  x: number;
  y: number;
  z: number;
}

let glowTex: THREE.Texture | null = null;
function getGlowTexture() {
  if (!glowTex) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.55, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    glowTex = new THREE.CanvasTexture(c);
  }
  return glowTex;
}

/** Writes the camera's current year + nearest period into the HUD without React re-renders. */
function Tracker({
  yearEl,
  dockEl,
  periods,
}: {
  yearEl: React.RefObject<HTMLSpanElement | null>;
  dockEl: React.RefObject<HTMLDivElement | null>;
  periods: PeriodWithArtists[];
}) {
  const { camera } = useThree();
  const frame = useRef(0);
  useFrame(() => {
    if (frame.current++ % 6 !== 0) return;
    const year = Math.round(YEAR0 + camera.position.x / SCALE);
    if (yearEl.current) {
      yearEl.current.textContent = String(THREE.MathUtils.clamp(year, 1080, 2026));
    }
    if (dockEl.current) {
      let best: string | null = null;
      let bestD = Infinity;
      for (const p of periods) {
        if (year >= p.startYear && year <= p.endYear) {
          const d = Math.abs(year - (p.startYear + p.endYear) / 2);
          if (d < bestD) {
            bestD = d;
            best = p.slug;
          }
        }
      }
      dockEl.current
        .querySelectorAll<HTMLButtonElement>("[data-period]")
        .forEach((b) => b.classList.toggle("active", b.dataset.period === best));
    }
  });
  return null;
}

function ArtistNode({
  artist,
  accent,
  x,
  y,
  depth,
  onSelect,
}: {
  artist: Artist;
  accent: string;
  x: number;
  y: number;
  depth: number;
  onSelect: (a: Artist, x: number) => void;
}) {
  const outer = useRef<THREE.Group>(null!);
  const inner = useRef<THREE.Group>(null!);
  const [hover, setHover] = useState(false);
  const tex = useSafeTexture(artist.portraitUrl);

  useFrame(({ camera }) => {
    const reveal = THREE.MathUtils.clamp(
      (ARTIST_REVEAL_Z - camera.position.z) / 4,
      0,
      1
    );
    // keep nodes a roughly constant size on screen: the closer you zoom,
    // the smaller they get in world units, opening space between names
    const sizeK = THREE.MathUtils.clamp(camera.position.z / 8, 0.27, 1.0);
    const s = reveal * sizeK * (hover ? 1.18 : 1);
    inner.current.scale.setScalar(THREE.MathUtils.lerp(inner.current.scale.x, s, 0.12));
    outer.current.visible = reveal > 0.02;
  });

  const stemH = Math.max(-0.65 - y, 0.1);
  return (
    <group ref={outer} position={[x, y, 0.22 + depth * 0.006]} visible={false}>
      {/* stem up to the period band (unscaled so it always connects) */}
      <mesh position={[0, stemH / 2, -0.05]}>
        <planeGeometry args={[0.012, stemH]} />
        <meshBasicMaterial color={accent} transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <group
        ref={inner}
        scale={0}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = "auto";
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(artist, x);
        }}
      >
        <mesh>
          <circleGeometry args={[0.3, 48]} />
          {tex ? (
            // key forces a fresh material once the texture arrives — reusing
            // the no-map material leaves the shader compiled without a map
            <meshBasicMaterial key="tex" map={tex} toneMapped={false} />
          ) : (
            <meshBasicMaterial key="plain" color="#1d1c20" />
          )}
        </mesh>
        <mesh>
          <ringGeometry args={[0.3, 0.335, 48]} />
          <meshBasicMaterial color={hover ? "#e8e4dc" : accent} />
        </mesh>
        <Text
          position={[0, -0.5, 0]}
          fontSize={0.135}
          color={hover ? "#e8e4dc" : "#b5b0a6"}
          anchorX="center"
          anchorY="top"
          letterSpacing={0.06}
          maxWidth={1.8}
          textAlign="center"
        >
          {artist.name}
        </Text>
        <Text
          position={[0, -0.7, 0]}
          fontSize={0.09}
          color={accent}
          anchorX="center"
          anchorY="top"
          letterSpacing={0.18}
        >
          {`${artist.activeFrom}–${artist.activeTo}`}
        </Text>
      </group>
    </group>
  );
}

function PeriodBand({
  period,
  index,
  onFocus,
}: {
  period: PeriodWithArtists;
  index: number;
  onFocus: (p: PeriodWithArtists) => void;
}) {
  const x0 = yearToX(period.startYear);
  const x1 = yearToX(period.endYear);
  const w = Math.max(x1 - x0, 0.8);
  const cx = (x0 + x1) / 2;
  // stagger depth: adjacent periods overlap in time, identical z would z-fight
  const z = index * 0.015;
  const labelRef = useRef<THREE.Group>(null!);
  const [hover, setHover] = useState(false);
  const glow = useMemo(() => getGlowTexture(), []);

  useFrame(({ camera }) => {
    // period title shrinks as you zoom in so artist layer takes over
    const k = THREE.MathUtils.clamp((camera.position.z - 6) / (Z_FAR - 6), 0.25, 1);
    labelRef.current?.scale.setScalar(k);
  });

  return (
    <group position={[0, 0, z]}>
      {/* era aura deep in the background */}
      <mesh position={[cx, -0.6, -8 - index * 0.1]}>
        <planeGeometry args={[Math.max(w * 1.7, 7), 10]} />
        <meshBasicMaterial
          map={glow}
          color={period.accentColor}
          transparent
          opacity={0.06}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh
        position={[cx, 0, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = "auto";
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onFocus(period);
        }}
      >
        <planeGeometry args={[w, 1.15]} />
        <meshBasicMaterial
          color={period.accentColor}
          transparent
          opacity={hover ? 0.24 : 0.14}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[cx, -0.62, 0.002]}>
        <planeGeometry args={[w, 0.025]} />
        <meshBasicMaterial
          color={period.accentColor}
          transparent
          opacity={hover ? 1 : 0.85}
          depthWrite={false}
        />
      </mesh>
      <group ref={labelRef} position={[cx, 0.08, 0.1]}>
        <Text
          fontSize={Math.min(0.5, w * 0.16)}
          color="#e8e4dc"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.12}
          maxWidth={w * 1.6}
          textAlign="center"
        >
          {period.name.toUpperCase()}
        </Text>
        <Text
          position={[0, -0.42, 0]}
          fontSize={0.16}
          color={period.accentColor}
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.3}
        >
          {`${period.startYear} — ${period.endYear}`}
        </Text>
      </group>
    </group>
  );
}

function CenturyTicks() {
  const ticks = useMemo(() => {
    const t: number[] = [];
    for (let y = 1100; y <= 2000; y += 100) t.push(y);
    return t;
  }, []);
  return (
    <group position={[0, 1.35, 0]}>
      <mesh position={[yearToX(1550), -0.29, 0]}>
        <planeGeometry args={[yearToX(2060) - yearToX(1060), 0.008]} />
        <meshBasicMaterial color="#3a372f" transparent opacity={0.7} depthWrite={false} />
      </mesh>
      {ticks.map((y) => (
        <group key={y} position={[yearToX(y), 0, 0]}>
          <mesh position={[0, -0.18, 0]}>
            <planeGeometry args={[0.014, 0.22]} />
            <meshBasicMaterial color="#4d493f" />
          </mesh>
          <Text fontSize={0.18} color="#6f6b60" anchorX="center" anchorY="bottom" letterSpacing={0.12}>
            {String(y)}
          </Text>
        </group>
      ))}
    </group>
  );
}

function Rig({ target, minY }: { target: React.MutableRefObject<CamTarget>; minY: number }) {
  const { camera, gl } = useThree();

  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let pinchDist = 0;

    const worldPerPixel = () => {
      const fovRad = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
      return (2 * target.current.z * Math.tan(fovRad / 2)) / el.clientHeight;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const t = target.current;
      const factor = Math.exp(e.deltaY * 0.0012);
      const newZ = THREE.MathUtils.clamp(t.z * factor, Z_NEAR, Z_FAR);
      // zoom toward cursor
      const rect = el.getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const fovRad = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
      const halfW = Math.tan(fovRad / 2) * (rect.width / rect.height);
      const worldX = t.x + ndcX * halfW * t.z;
      const k = newZ / t.z;
      t.x = worldX - (worldX - t.x) * k;
      t.z = newZ;
      clampPan(t);
    };

    const clampPan = (t: CamTarget) => {
      t.x = THREE.MathUtils.clamp(t.x, yearToX(1060), yearToX(2060));
      t.y = THREE.MathUtils.clamp(t.y, minY, 1.6);
    };

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const t = target.current;
      const wpp = worldPerPixel();
      t.x -= (e.clientX - lastX) * wpp;
      t.y += (e.clientY - lastY) * wpp;
      lastX = e.clientX;
      lastY = e.clientY;
      clampPan(t);
    };
    const onUp = () => (dragging = false);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchDist > 0) {
        e.preventDefault();
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const t = target.current;
        t.z = THREE.MathUtils.clamp(t.z * (pinchDist / d), Z_NEAR, Z_FAR);
        pinchDist = d;
      }
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, [camera, gl, target, minY]);

  useFrame(() => {
    const t = target.current;
    camera.position.x += (t.x - camera.position.x) * 0.085;
    camera.position.y += (t.y - camera.position.y) * 0.085;
    camera.position.z += (t.z - camera.position.z) * 0.085;
  });

  return null;
}

export default function Timeline({ periods }: { periods: PeriodWithArtists[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Artist | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLSpanElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const camTarget = useRef<CamTarget>({
    x: yearToX(1560),
    y: -0.4,
    z: Z_FAR,
  });

  // chronological x, packed into lanes: nodes that would overlap a
  // neighbour expand downward into the next row instead
  const artistLayout = useMemo(() => {
    const GAP = 0.8;
    const flat = periods
      .flatMap((p) =>
        p.artists.map((a) => ({
          artist: a,
          accent: p.accentColor,
          x: yearToX((a.activeFrom + a.activeTo) / 2),
        }))
      )
      .sort((q, r) => q.x - r.x);
    const laneLast: number[] = [];
    return flat.map((e, i) => {
      let lane = laneLast.findIndex((last) => e.x - last >= GAP);
      if (lane === -1) {
        lane = laneLast.length;
        laneLast.push(e.x);
      } else {
        laneLast[lane] = e.x;
      }
      return { ...e, y: -1.65 - lane * 1.05, depth: i };
    });
  }, [periods]);

  useEffect(() => {
    let done = false;
    const fade = () => {
      if (done) return;
      done = true;
      gsap.to(hintRef.current, { opacity: 0, duration: 1.4, delay: 2.5 });
    };
    window.addEventListener("wheel", fade, { passive: true });
    window.addEventListener("pointerdown", fade);
    const t = setTimeout(fade, 9000);
    return () => {
      window.removeEventListener("wheel", fade);
      window.removeEventListener("pointerdown", fade);
      clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    if (selected && cardRef.current) {
      gsap.fromTo(
        cardRef.current,
        { opacity: 0, x: 40 },
        { opacity: 1, x: 0, duration: 0.6, ease: "power3.out" }
      );
    }
  }, [selected]);

  const selectArtist = (a: Artist, x: number) => {
    setSelected(a);
    const t = camTarget.current;
    t.x = x;
    t.z = Math.min(t.z, 7);
  };

  const focusPeriod = (p: PeriodWithArtists) => {
    setSelected(null);
    const t = camTarget.current;
    t.x = yearToX((p.startYear + p.endYear) / 2);
    t.y = -0.9;
    t.z = 8.5;
  };

  const enterMuseum = (slug: string) => {
    gsap.to(veilRef.current, {
      opacity: 1,
      duration: 0.8,
      ease: "power2.inOut",
      onComplete: () => router.push(`/museum/${slug}`),
    });
  };

  const accentFor = (a: Artist) =>
    periods.find((p) => p.id === a.periodId)?.accentColor ?? "#c9a96a";

  return (
    <main style={{ position: "fixed", inset: 0 }}>
      <Canvas
        camera={{ position: [yearToX(1560), -0.4, Z_FAR], fov: 45 }}
        onCreated={({ gl, scene }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          if (process.env.NODE_ENV === "development") {
            (window as unknown as Record<string, unknown>).__tlScene = scene;
          }
        }}
        onPointerMissed={() => setSelected(null)}
      >
        <color attach="background" args={["#0a0a0c"]} />
        <fog attach="fog" args={["#0a0a0c", 36, 72]} />
        <Rig target={camTarget} minY={Math.min(...artistLayout.map((e) => e.y), -4) - 1.6} />
        <Tracker yearEl={yearRef} dockEl={dockRef} periods={periods} />
        <CenturyTicks />
        {periods.map((p, i) => (
          <PeriodBand key={p.id} period={p} index={i} onFocus={focusPeriod} />
        ))}
        {artistLayout.map((e) => (
          <ArtistNode
            key={e.artist.id}
            artist={e.artist}
            accent={e.accent}
            x={e.x}
            y={e.y}
            depth={e.depth}
            onSelect={selectArtist}
          />
        ))}
        <Sparkles count={140} scale={[70, 14, 6]} position={[yearToX(1560), -1, -4]} size={1.2} speed={0.18} color="#5c5648" />
      </Canvas>

      <a href="/" className="btn hud" style={{ top: "3vh", left: "3vw" }}>
        ← Museum Entrance
      </a>

      <div className="year-readout" aria-hidden>
        <span ref={yearRef}>1560</span>
      </div>

      <div className="period-dock" ref={dockRef}>
        {periods.map((p) => (
          <button
            key={p.id}
            data-period={p.slug}
            style={{ "--accent": p.accentColor } as React.CSSProperties}
            onClick={() => focusPeriod(p)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="timeline-hint" ref={hintRef}>
        Scroll to travel through time · Drag to pan · Double-click a period to dive in
      </div>

      {selected && (
        <div ref={cardRef} className="place-card">
          <button className="close" onClick={() => setSelected(null)}>✕</button>
          {selected.portraitUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="portrait" src={selected.portraitUrl} alt={selected.name} />
          )}
          <h2>{selected.name}</h2>
          <div className="dates">
            {selected.birthYear ?? "?"} — {selected.deathYear ?? "present"}
          </div>
          <div className="rule" style={{ background: accentFor(selected) }} />
          <p>{selected.bio}</p>
          <p className="why">{selected.whyTheyMattered}</p>
          <div className="actions">
            <button className="btn" onClick={() => enterMuseum(selected.slug)}>
              Enter their museum
            </button>
          </div>
        </div>
      )}

      <div
        ref={veilRef}
        style={{
          position: "fixed",
          inset: 0,
          background: "#050507",
          opacity: 0,
          pointerEvents: "none",
          zIndex: 50,
        }}
      />
    </main>
  );
}
