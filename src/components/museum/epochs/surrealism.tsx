"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Opening } from "../engine/kit";
import type { Room } from "../engine/layout";
import { FRAMES } from "../engine/frames";
import { entranceWall } from "../engine/parts";
import Prop from "../engine/Prop";
import type { Epoch } from "../engine/types";

const TOP = 4.7;

/** Things that should not float, floating. */
function Dream({ room }: { room: Room }) {
  const rock = useRef<THREE.Group>(null);
  const door = useRef<THREE.Group>(null);
  const clock = useRef<THREE.Group>(null);
  useFrame(({ clock: c }) => {
    const t = c.elapsedTime;
    if (rock.current) rock.current.position.y = 6.6 + Math.sin(t * 0.35) * 0.18;
    if (door.current) {
      door.current.position.y = 5.3 + Math.sin(t * 0.42 + 2) * 0.14;
      door.current.rotation.y = 0.6 + Math.sin(t * 0.16) * 0.25;
    }
    if (clock.current) {
      clock.current.position.y = 3.6 + Math.sin(t * 0.5 + 1) * 0.12;
      clock.current.rotation.z = 0.3 + Math.sin(t * 0.3) * 0.12;
    }
  });
  return (
    <>
      <group ref={rock} position={[1.2, 6.6, -room.halfL * 0.35]}>
        <mesh castShadow scale={[1.5, 1.05, 1.25]} rotation={[0.3, 0.4, 0.2]}>
          <dodecahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#8f8578" roughness={0.95} flatShading />
        </mesh>
      </group>
      <group ref={door} position={[-1.6, 5.3, room.halfL * 0.15]}>
        <mesh castShadow>
          <boxGeometry args={[0.95, 2, 0.06]} />
          <meshStandardMaterial color="#2d6f8f" roughness={0.5} />
        </mesh>
        <mesh position={[0.36, -0.05, 0.05]}>
          <sphereGeometry args={[0.045, 16, 12]} />
          <meshStandardMaterial color="#d9ac4f" metalness={1} roughness={0.25} />
        </mesh>
      </group>
      <group ref={clock} position={[0.9, 3.6, room.halfL * 0.38]}>
        <Prop model="mantel_clock_01" x={0} z={0} height={0.42} floating />
      </group>
    </>
  );
}

/** A de Chirico piazza without a roof, tiled out into the desert. */
const surrealism: Epoch = {
  room: { width: 11, height: TOP, bay: 4.3, margin: 2.4, hang: 1.8, maxW: 2.4, maxH: 1.8 },
  floor: { tex: "floor_tiles_06", tile: 5.2, color: "#a08e78", polish: 0.3, rough: 0.6, relief: 0.3 },
  materials: {
    wall: { tex: "yellow_plaster", tile: 3.4, color: "#c99566" },
    pale: { tex: "white_plaster_02", tile: 3, color: "#ecdcc0" },
    shade: { tex: "plastered_wall_04", tile: 3, color: "#7c4a38" },
    door: { color: "#2b5f4c", rough: 0.5 },
    brass: { color: "#d9ac4f", metal: 0.95, rough: 0.28 },
    red: { color: "#b7342a", rough: 0.32 },
  },
  frame: FRAMES.brass,
  sky: { name: "goegap", rotation: 2.6 },
  sun: { from: [0.75, 0.58, 0.45], color: "#ffd9a0", intensity: 5 },
  bounce: { ceiling: "#7fa6e0", walls: "#e6b683", floor: "#c9ad86", strength: 0.62 },
  wash: { color: "#ffe9c4", strength: 0.2 },
  build(k, r) {
    const ends = [-r.halfL + r.margin / 2, r.halfL - r.margin / 2];
    k.sides((lx, _n, len) => {
      const arches = ends.map((z): Opening => ({ kind: "round", x: lx(z), y: -0.02, w: 1.5, h: 3.5 }));
      const eyes = r.bayCentres.map((z): Opening => ({ kind: "round", x: lx(z), y: 3.35, w: 0.7, h: 0.95 }));
      k.wallPanel("wall", len, 0, TOP, [...arches, ...eyes], 0.7);
      eyes.forEach((o) => k.surround("pale", o, 0.07, 0.04));
      arches.forEach((o) => k.surround("pale", o, 0.12, 0.05, true));
      k.box("pale", len, 0.16, 0.95, 0, TOP + 0.08, -0.32);
      k.box("shade", len, 0.24, 0.03, 0, 0.12, 0.015);
    });
    k.wall("back", (len) => {
      k.wallPanel("wall", len, 0, TOP, [], 0.7);
      k.box("pale", len, 0.16, 0.95, 0, TOP + 0.08, -0.32);
      k.box("shade", len, 0.24, 0.03, 0, 0.12, 0.015);
    });
    entranceWall(k, { wall: "wall", trim: "pale", door: "door", knob: "brass", top: TOP, kind: "round" });
    k.wall("front", (len) => k.box("pale", len, 0.16, 0.95, 0, TOP + 0.08, -0.32));
    // a staircase to nowhere, a perfect sphere, a lone tower outside
    for (let i = 0; i < 9; i++) k.box("pale", 1, 0.2, 0.34, 1.9, 0.1 + i * 0.2, 1.4 - i * 0.34);
    k.sphere("red", 0.62, -1.5, 0.62, -0.9, 48);
    k.cylinder("shade", 2.6, 2.9, 15, -20, 7.5, -r.halfL - 14, 32);
    k.cylinder("pale", 2.9, 2.9, 0.5, -20, 15, -r.halfL - 14, 32);
  },
  props: (r) => r.empty.map((e) => ({ model: "mid_century_lounge_chair", x: e.side * (r.halfW - 0.9), z: e.z, rotationY: (-e.side * Math.PI) / 2 })),
  colliders: () => [
    { kind: "box", x: 1.9, z: 0.04, hx: 0.52, hz: 1.55 },
    { kind: "circle", x: -1.5, z: -0.9, r: 0.62 },
  ],
  extras: (r) => <Dream room={r} />,
};
export default surrealism;
