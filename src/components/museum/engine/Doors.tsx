"use client";

import { Text } from "@react-three/drei";
import type { Room } from "./layout";
import { DOOR, LABEL_FONT, SIDE_DOOR, sideDoorX } from "./parts";

export interface DoorSign {
  id: "timeline" | "previous" | "next";
  title: string;
  sub: string;
}

/** World x of a door; the entrance wall faces -z, so its left is our +x. */
export const doorX = (id: DoorSign["id"], room: Room) =>
  id === "timeline" ? 0 : (id === "previous" ? 1 : -1) * sideDoorX(room.halfW);

/** Name plates over the doors, and the invisible areas that make them tappable. */
export default function Doors({ room, signs, onOpen }: { room: Room; signs: DoorSign[]; onOpen: (id: DoorSign["id"]) => void }) {
  return (
    <>
      {signs.map((s) => {
        const d = s.id === "timeline" ? DOOR : SIDE_DOOR;
        const w = s.id === "timeline" ? 1.2 : 1.45;
        return (
          <group key={s.id} position={[doorX(s.id, room), 0, room.halfL]} rotation={[0, Math.PI, 0]}>
            <group position={[0, d.h + 0.38, 0.03]}>
              <mesh>
                <boxGeometry args={[w, 0.32, 0.03]} />
                <meshStandardMaterial color="#1b1814" roughness={0.45} />
              </mesh>
              <Text font={LABEL_FONT} position={[0, 0.045, 0.02]} fontSize={0.105} maxWidth={w - 0.1} color="#f0e6d0" anchorX="center" anchorY="middle" whiteSpace="nowrap" scale={Math.min(1, 24 / s.title.length)}>
                {s.title}
              </Text>
              <Text font={LABEL_FONT} position={[0, -0.085, 0.02]} fontSize={0.055} color="#c9a96a" anchorX="center" anchorY="middle" letterSpacing={0.06}>
                {s.sub}
              </Text>
            </group>
            <mesh
              position={[0, d.h / 2, 0.1]}
              visible={false}
              onClick={(e) => {
                e.stopPropagation();
                onOpen(s.id);
              }}
            >
              <planeGeometry args={[d.w, d.h]} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}
