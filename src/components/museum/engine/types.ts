import type * as THREE from "three";
import type { ReactNode } from "react";
import type { Kit } from "./kit";
import type { Collider, Room, RoomSpec } from "./layout";

export interface MaterialSpec {
  /** folder in public/textures */
  tex?: string;
  /** metres covered by one repeat of the texture */
  tile?: number;
  color?: string;
  rough?: number;
  metal?: number;
  /** strength of the normal map */
  relief?: number;
  /** colour of self-illumination (lamps, flames, neon) */
  glow?: string;
  glowStrength?: number;
  /** light spilling into the air around it: size in metres and strength */
  halo?: { size: number; strength: number };
  /** painted-on-the-fly texture, mapped with the geometry's own uvs */
  paint?: () => THREE.Texture;
  /** "add" for light pools, "alpha" for decals */
  blend?: "add" | "alpha";
  opacity?: number;
  doubleSided?: boolean;
  castShadow?: boolean;
}

export interface FloorSpec extends MaterialSpec {
  /** 0 = matte, 1 = mirror. Real reflections on desktop, gloss on phones. */
  polish?: number;
}

export interface FrameSpec {
  /** [distance from canvas edge, height off the wall] from inside to outside */
  profile: [number, number][];
  color: string;
  metal?: number;
  rough?: number;
  /** row of beads at this distance from the canvas edge */
  beads?: number;
  /** gothic gable on top */
  gable?: boolean;
  /** white mat between canvas and frame, metres */
  mat?: number;
}

export interface PropSpec {
  model: string;
  x: number;
  z: number;
  y?: number;
  rotationY?: number;
  /** scale to this height in metres (models are real-world size otherwise) */
  height?: number;
  tint?: string;
  /** y is the top of the model (chandeliers) */
  hanging?: boolean;
  /** not resting on anything, so it casts no contact shadow */
  floating?: boolean;
}

export interface Lamp {
  position: THREE.Vector3Tuple;
  color: string;
  intensity: number;
  distance?: number;
  flicker?: boolean;
  /** visible glow around the lamp, metres across */
  halo?: number;
}

export interface Epoch {
  room: RoomSpec;
  floor: FloorSpec;
  materials: Record<string, MaterialSpec>;
  frame: FrameSpec;
  /** panorama in public/skies, seen through every window */
  sky: { name: string; rotation?: number; brightness?: number };
  /** `from` points from the room towards the sun */
  sun?: { from: THREE.Vector3Tuple; color: string; intensity: number; shafts?: number };
  /** what light bouncing around the room picks up */
  bounce: { ceiling: string; walls: string; floor: string; strength: number; /** colour of the bright spots metals reflect; the sun by default */ glow?: string; /** how bright those spots are */ glowLevel?: number };
  /** the picture light on the wall around each painting */
  wash: { color: string; strength: number };
  lamps?: (r: Room) => Lamp[];
  build: (k: Kit, r: Room) => void;
  props?: (r: Room) => PropSpec[];
  colliders?: (r: Room) => Collider[];
  /** anything animated or otherwise special */
  extras?: (r: Room) => ReactNode;
  haze?: { color: string; near: number; far: number };
}
