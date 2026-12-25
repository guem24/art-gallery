"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { preconnect, preload } from "react-dom";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PointerLockControls, useProgress } from "@react-three/drei";
import { QualityGuard, useResolution } from "./engine/Quality";
import type { PointerLockControls as PLCImpl } from "three-stdlib";
import * as THREE from "three";
import type { Artist, Neighbour, Painting, Period } from "@/db/queries";
import { onlyUpTo, warmImage } from "@/lib/imageQueue";
import { useIsTouch } from "@/lib/useDevice";
import { FULL_SIZE } from "@/lib/useSafeTexture";
import FlatGallery, { useWebGL } from "./FlatGallery";
import { epochFor } from "./epochs";
import Doors, { doorX, type DoorSign } from "./engine/Doors";
import HungPainting from "./engine/HungPainting";
import Joystick from "./engine/Joystick";
import { compileAhead } from "./engine/compile";
import Fallback from "./engine/Fallback";
import Light, { Sky, LIGHT_LEVELS, LIGHT_MODES, type LightMode } from "./engine/Light";
import Probe from "./engine/Probe";
import Prop, { modelUrl } from "./engine/Prop";
import Shell, { mirrors, surfaceUrls } from "./engine/Shell";
import { DragLook, EYE, Gaze, Walker, viewpoint, type Glide, type Target } from "./engine/Visitor";
import { layoutRoom, tourOrder } from "./engine/layout";
import { DOOR, SIDE_DOOR } from "./engine/parts";
import Inspect from "./Inspect";

const FOV = 62;
const LIGHT_STORAGE_KEY = "museum-lighting";

/** Lets automated checks place the camera (development only). */
function DevHook() {
  const { camera, scene, gl, advance } = useThree();
  useEffect(() => {
    if (process.env.NODE_ENV === "development") Object.assign(window, { __museum: { camera, scene, gl, advance } });
  }, [camera, scene, gl, advance]);
  return null;
}

/** Builds the shaders of the finished room before anything is drawn. */
function Compile({ mirrored, onCompiled }: { mirrored: boolean; onCompiled: () => void }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let gone = false;
    compileAhead(gl, scene, camera, scene, mirrored).then(() => !gone && onCompiled());
    return () => {
      gone = true;
    };
  }, [gl, scene, camera, mirrored, onCompiled]);
  return null;
}

/** Reports once its neighbours in the scene are loaded and have been drawn. */
function Drawn({ onDrawn }: { onDrawn: () => void }) {
  const frames = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  // drawing was on hold while the shaders were built and does not resume by itself
  useEffect(() => invalidate(), [invalidate]);
  useFrame(() => {
    if (++frames.current === 3) onDrawn();
  });
  return null;
}

/** How long the doors wait for furniture and sky once the building stands. */
const GRACE_MS = 1200;

/**
 * The visitor reads about the artist while the room is prepared: building
 * first, then furniture, and full-size paintings once the doors are open.
 */
function useOpening() {
  const [compiled, setCompiled] = useState(false);
  const [built, setBuilt] = useState(false);
  const [open, setOpen] = useState(false);
  const onCompiled = useCallback(() => setCompiled(true), []);
  const onBuilt = useCallback(() => setBuilt(true), []);
  useEffect(() => {
    onlyUpTo(FULL_SIZE - 1);
    return () => onlyUpTo(Infinity);
  }, []);
  useEffect(() => {
    if (!built) return;
    const since = performance.now();
    let quiet = 0;
    const id = setInterval(() => {
      quiet = useProgress.getState().active ? 0 : quiet + 1;
      if (quiet < 2 && performance.now() - since < GRACE_MS) return;
      clearInterval(id);
      setOpen(true);
      onlyUpTo(Infinity);
    }, 80);
    return () => clearInterval(id);
  }, [built]);
  return { compiled, built, open, onCompiled, onBuilt };
}

type Mode = "lobby" | "walk" | "tour";

export default function Museum({
  artist,
  period,
  paintings: collection,
  neighbours,
}: {
  artist: Artist;
  period: Period;
  paintings: Painting[];
  neighbours: { previous: Neighbour; next: Neighbour };
}) {
  const router = useRouter();
  const lite = useIsTouch();
  const epoch = epochFor(period.slug);
  // the wall is rehung without works whose image turns out to be gone
  const [missing, setMissing] = useState<number[]>([]);
  const onMissing = useCallback((p: Painting) => setMissing((m) => (m.includes(p.id) ? m : [...m, p.id])), []);
  const paintings = useMemo(() => collection.filter((p) => !missing.includes(p.id)), [collection, missing]);
  const room = useMemo(() => layoutRoom(paintings, epoch.room), [paintings, epoch]);
  const colliders = useMemo(() => epoch.colliders?.(room) ?? [], [epoch, room]);
  const props = useMemo(() => epoch.props?.(room) ?? [], [epoch, room]);
  const tour = useMemo(() => tourOrder(room), [room]);

  // start on the walls while the 3D code is still arriving
  surfaceUrls(epoch).forEach((url) => preload(url, { as: "fetch", crossOrigin: "anonymous", fetchPriority: "high" }));
  new Set(props.map((p) => modelUrl(p.model))).forEach((url) => preload(url, { as: "fetch", crossOrigin: "anonymous", fetchPriority: "low" }));
  preconnect("https://upload.wikimedia.org", { crossOrigin: "anonymous" });
  const webgl = useWebGL();
  const [broken, setBroken] = useState(false);
  const { compiled, built, open, onCompiled, onBuilt } = useOpening();

  const [mode, setMode] = useState<Mode>("lobby");
  const [lightMode, setLightMode] = useState<LightMode>("normal");
  const [inspecting, setInspecting] = useState<Painting | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  /** place in the tour; -1 before the first work */
  const [step, setStep] = useState(-1);
  const [begun, setBegun] = useState<"walk" | "tour" | null>(null);
  /** what to do as soon as the doors open */
  const [eager, setEager] = useState<"walk" | "tour" | null>(null);
  const { resolution, decline } = useResolution();
  const [debug, setDebug] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const lock = useRef<PLCImpl | null>(null);
  const moveRef = useRef({ x: 0, y: 0 });
  const glideRef = useRef<Glide | null>(null);
  const draggedRef = useRef(false);
  const probeRef = useRef<HTMLDivElement>(null);
  const inspectingRef = useRef(false);
  inspectingRef.current = !!inspecting;

  const levels = LIGHT_LEVELS[lightMode];

  useEffect(() => {
    setDebug(new URLSearchParams(location.search).has("debug"));
    const saved = localStorage.getItem(LIGHT_STORAGE_KEY) as LightMode | null;
    if (saved && LIGHT_MODES.includes(saved)) setLightMode(saved);
  }, []);

  const changeLight = useCallback((m: LightMode) => {
    setLightMode(m);
    localStorage.setItem(LIGHT_STORAGE_KEY, m);
  }, []);

  /* ---------- where things lead ---------- */

  const signs = useMemo<DoorSign[]>(
    () => [
      { id: "previous", title: neighbours.previous.name, sub: neighbours.previous.period },
      { id: "timeline", title: "Timeline", sub: "All epochs" },
      { id: "next", title: neighbours.next.name, sub: neighbours.next.period },
    ],
    [neighbours]
  );

  const hrefs = useMemo(
    () => ({
      timeline: `/timeline?at=${artist.slug}`,
      previous: `/museum/${neighbours.previous.slug}`,
      next: `/museum/${neighbours.next.slug}`,
    }),
    [neighbours, artist.slug]
  );
  useEffect(() => {
    if (open) Object.values(hrefs).forEach((href) => router.prefetch(href));
  }, [open, hrefs, router]);

  const leavingRef = useRef(false);
  const leave = useCallback(
    (to: DoorSign["id"]) => {
      if (leavingRef.current) return;
      leavingRef.current = true;
      lock.current?.unlock();
      setLeaving(true);
      setTimeout(() => router.push(hrefs[to]), 320);
    },
    [hrefs, router]
  );

  const inspect = useCallback((p: Painting) => {
    if (draggedRef.current) return; // the tap that ends a look-around drag
    setInspecting(p);
    setStep(tour.findIndex((s) => s.painting.id === p.id));
    lock.current?.unlock();
  }, [tour]);

  const targets = useMemo<Target[]>(
    () => [
      ...room.slots.map((s) => ({
        id: `p${s.painting.id}`,
        position: new THREE.Vector3(...s.position),
        normal: new THREE.Vector3(Math.sin(s.rotationY), 0, Math.cos(s.rotationY)),
        radius: Math.min(s.width, s.height) / 2,
        reach: 5,
      })),
      ...signs.map((s) => {
        const d = s.id === "timeline" ? DOOR : SIDE_DOOR;
        return {
          id: s.id,
          position: new THREE.Vector3(doorX(s.id, room), 1.5, room.halfL),
          normal: new THREE.Vector3(0, 0, -1),
          radius: d.w / 2,
          reach: 4.2,
        };
      }),
    ],
    [room, signs]
  );

  const focusedPainting = focus?.startsWith("p") ? paintings.find((p) => `p${p.id}` === focus) : undefined;
  const focusedDoor = signs.find((s) => s.id === focus);

  // the close-up is a much larger file: fetch it while the visitor stands there
  useEffect(() => {
    if (!focusedPainting || mode === "lobby") return;
    const t = setTimeout(() => warmImage(focusedPainting.imageLargeUrl), 400);
    return () => clearTimeout(t);
  }, [focusedPainting, mode]);

  // "next work" continues from the one in front of a walking visitor
  useEffect(() => {
    if (mode !== "walk" || !focusedPainting || glideRef.current) return;
    setStep(tour.findIndex((s) => s.painting.id === focusedPainting.id));
  }, [mode, focusedPainting, tour]);

  /* ---------- guided tour ---------- */

  const visit = useCallback(
    (i: number) => {
      if (!tour.length) return 0;
      const n = ((i % tour.length) + tour.length) % tour.length;
      setStep(n);
      glideRef.current = viewpoint(tour[n], room, colliders, FOV, window.innerWidth / window.innerHeight);
      return n;
    },
    [tour, room, colliders]
  );

  const start = (how: "walk" | "tour") => {
    if (!open) return setEager(how);
    setEager(null);
    if (how === "tour" || lite) setBegun(how);
    if (how === "tour") {
      setMode("tour");
      visit(Math.max(0, step));
    } else {
      glideRef.current = null;
      if (lite) setMode("walk");
      else lock.current?.lock(); // onLock switches the mode
    }
  };
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    if (open && eager) startRef.current(eager);
  }, [open, eager]);

  // the browser may refuse to capture the mouse; do not leave the visitor stuck
  useEffect(() => {
    const onError = () => setMode((m) => (m === "walk" ? "lobby" : m));
    document.addEventListener("pointerlockerror", onError);
    return () => document.removeEventListener("pointerlockerror", onError);
  }, []);

  const closeInspect = useCallback(() => {
    setInspecting(null);
    // browsers refuse to re-lock for a moment after Esc; the lobby is the fallback
    if (mode === "walk" && !lite) lock.current?.lock();
  }, [mode, lite]);

  const stepInspect = useCallback(
    (d: 1 | -1) => {
      const i = tour.findIndex((s) => s.painting.id === inspecting?.id);
      const n = visit(i + d);
      setInspecting(tour[n]?.painting ?? null);
    },
    [tour, inspecting, visit]
  );

  /* ---------- keys and clicks ---------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (inspecting || mode === "lobby" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "KeyL") changeLight(LIGHT_MODES[(LIGHT_MODES.indexOf(lightMode) + 1) % LIGHT_MODES.length]);
      if (e.code === "KeyN" || (mode === "tour" && e.code === "ArrowRight")) visit(step + 1);
      if (e.code === "KeyB" || (mode === "tour" && e.code === "ArrowLeft")) visit(step - 1);
      if (mode === "tour" && e.code === "Escape") setMode("lobby");
      const onButton = e.code === "Enter" && e.target instanceof HTMLElement && e.target.closest("button, a");
      if ((e.code === "Enter" || e.code === "KeyE") && !e.repeat && !onButton) {
        // or this very key press would also activate the close button that gets the focus
        e.preventDefault();
        if (focusedPainting) inspect(focusedPainting);
        else if (focusedDoor) leave(focusedDoor.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, inspecting, lightMode, step, visit, changeLight, focusedPainting, focusedDoor, inspect, leave]);

  // while the mouse is captured, a click acts on whatever is in view
  useEffect(() => {
    if (mode !== "walk" || lite || inspecting) return;
    const onClick = () => {
      if (!document.pointerLockElement) return;
      if (focusedPainting) inspect(focusedPainting);
      else if (focusedDoor) leave(focusedDoor.id);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [mode, lite, inspecting, focusedPainting, focusedDoor, inspect, leave]);

  const roaming = mode !== "lobby" && !inspecting;
  const tapOnly = lite || mode === "tour";
  const place = inspecting ? tour.findIndex((s) => s.painting.id === inspecting.id) : -1;
  const closeUp = inspecting && (
    <Inspect
      painting={inspecting}
      artist={artist}
      position={`${place + 1} of ${tour.length}`}
      upcoming={[tour[(place + 1) % tour.length]?.painting, tour[(place - 1 + tour.length) % tour.length]?.painting]}
      onStep={stepInspect}
      onClose={closeInspect}
    />
  );

  if (!webgl || broken)
    return (
      <>
        <FlatGallery artist={artist} period={period} works={tour.map((s) => s.painting)} hrefs={hrefs} neighbours={neighbours} onOpen={setInspecting} />
        {closeUp}
      </>
    );

  return (
    <main className="museum" data-ready={open}>
      <Fallback onError={() => setBroken(true)}>
        <Canvas
          shadows={{ type: THREE.PCFSoftShadowMap }}
          camera={{ position: [0, EYE, room.halfL - 1.4], fov: FOV, near: 0.08, far: 200 }}
          frameloop={compiled ? "always" : "never"}
          dpr={[Math.min(1, resolution), resolution]}
          gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
        >
          <DevHook />
          {mode !== "lobby" && <QualityGuard onDecline={decline} />}
          <Suspense fallback={null}>
            <Light epoch={epoch} room={room} levels={levels} lite={lite} />
            <Shell epoch={epoch} room={room} sunLevel={levels.sun} lite={lite} />
            <Compile mirrored={mirrors(epoch, lite)} onCompiled={onCompiled} />
            {compiled && <Drawn onDrawn={onBuilt} />}
          </Suspense>
          {built && (
            <>
              <Fallback>
                <Suspense fallback={null}>
                  <Sky epoch={epoch} level={levels.sky} />
                </Suspense>
              </Fallback>
              {props.map((p, i) => (
                <Fallback key={i}>
                  <Suspense fallback={null}>
                    <Prop {...p} mirrored={mirrors(epoch, lite)} />
                  </Suspense>
                </Fallback>
              ))}
              <Fallback>
                <Suspense fallback={null}>{epoch.extras?.(room)}</Suspense>
              </Fallback>
            </>
          )}
          {room.slots.map((s) => (
            <HungPainting
              key={s.painting.id}
              slot={s}
              frame={epoch.frame}
              wash={{ color: epoch.wash.color, strength: epoch.wash.strength * levels.wash }}
              brightness={levels.art}
              onSelect={(p) => tapOnly && inspect(p)}
              onMissing={onMissing}
            />
          ))}
          <Suspense fallback={null}>
            <Doors room={room} signs={signs} onOpen={(id) => tapOnly && !draggedRef.current && leave(id)} />
          </Suspense>

          <Walker room={room} colliders={colliders} enabled={roaming} arrows={mode === "walk"} moveRef={moveRef} glideRef={glideRef} />
          <Gaze targets={targets} onChange={setFocus} />
          <DragLook enabled={roaming && tapOnly} draggedRef={draggedRef} glideRef={glideRef} />
          {!lite && (
            <PointerLockControls
              ref={lock as React.Ref<PLCImpl>}
              selector="#never-lock-by-selector"
              onLock={() => {
                setMode("walk");
                setBegun("walk");
              }}
              onUnlock={() => !inspectingRef.current && setMode((m) => (m === "walk" ? "lobby" : m))}
            />
          )}
          {debug && <Probe out={probeRef} />}
        </Canvas>
      </Fallback>
      {/* the epoch out of focus until the room itself is there */}
      <div className={`poster${open ? " gone" : ""}`} style={{ backgroundImage: `url(/epochs/small/${period.slug}.webp)` }} />

      {mode === "walk" && !inspecting && !lite && <div className={`crosshair${focus ? " active" : ""}`} />}
      {debug && <div ref={probeRef} className="probe" />}
      {lite && mode === "walk" && !inspecting && <Joystick moveRef={moveRef} />}

      {roaming && (
        <div className="hud-top">
          {tapOnly && (
            <div className="hud-exits">
              <button className="btn" onClick={() => leave("timeline")}>← Timeline</button>
              <button className="btn" onClick={() => setMode("lobby")}>Pause</button>
            </div>
          )}
          <div className="light-switch" role="group" aria-label="Lighting">
            {LIGHT_MODES.map((m) => (
              <button key={m} className={`light-btn${lightMode === m ? " active" : ""}`} aria-pressed={lightMode === m} onClick={() => changeLight(m)}>
                {m}
              </button>
            ))}
          </div>
        </div>
      )}

      {roaming && (
        <div className="hud-bottom">
          {(focusedPainting || focusedDoor) && (
            <button
              key={focus}
              className="caption"
              onClick={() => (focusedPainting ? inspect(focusedPainting) : focusedDoor && leave(focusedDoor.id))}
            >
              <strong className="font-display">{focusedPainting?.title ?? (focusedDoor!.id === "timeline" ? "Back to the timeline" : focusedDoor!.title)}</strong>
              <span>
                {focusedPainting
                  ? [focusedPainting.year, `${lite ? "Tap" : "Click"} to look closer`].filter(Boolean).join(" · ")
                  : `${focusedDoor!.sub} · ${lite ? "Tap" : "Click"} to go through`}
              </span>
            </button>
          )}
          {mode === "tour" && (
            <div className="tour-bar">
              <button className="icon-btn" onClick={() => visit(step - 1)} aria-label="Previous work">←</button>
              <span>{Math.min(step, tour.length - 1) + 1} of {tour.length}</span>
              <button className="icon-btn" onClick={() => visit(step + 1)} aria-label="Next work">→</button>
            </div>
          )}
        </div>
      )}

      {mode === "lobby" && !inspecting && (
        <div className="lobby">
          <div className="lobby-card">
            <p className="lobby-period" style={{ color: `color-mix(in oklab, ${period.accentColor} 55%, #f3ead8)` }}>
              {period.name}, {period.startYear} to {period.endYear === 2026 ? "today" : period.endYear}
            </p>
            <h1 className="font-display">{artist.name}</h1>
            <p className="lobby-bio">{artist.bio}</p>
            <div className="lobby-actions">
              <button className="btn primary" onClick={() => start("walk")}>
                {eager === "walk" ? "Opening the doors…" : begun ? "Keep walking" : "Walk in"}
              </button>
              <button className="btn" onClick={() => start("tour")}>
                {eager === "tour" ? "Opening the doors…" : begun === "tour" ? "Continue the tour" : "Take the guided tour"}
              </button>
            </div>
            <div className={`preparing${open ? " done" : ""}`} role="status">{open ? "" : <span className="sr-only">Preparing the gallery</span>}</div>
            <p className="lobby-keys">
              {lite ? (
                <>Drag to look around, use the stick to walk. Tap a painting or a door.</>
              ) : (
                <><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk, mouse to look, <kbd>Shift</kbd> faster, <kbd>N</kbd> next work, <kbd>L</kbd> lighting, <kbd>Esc</kbd> pause</>
              )}
            </p>
            <nav className="lobby-nav">
              <button onClick={() => leave("previous")}>← {neighbours.previous.name}</button>
              <button onClick={() => leave("timeline")}>Timeline</button>
              <button onClick={() => leave("next")}>{neighbours.next.name} →</button>
            </nav>
          </div>
        </div>
      )}

      {closeUp}
      <div className={`exit-veil${leaving ? " on" : ""}`} />
    </main>
  );
}
