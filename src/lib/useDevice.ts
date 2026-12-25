"use client";

import { useSyncExternalStore } from "react";

const COARSE = "(pointer: coarse)";

const subscribe = (onChange: () => void) => {
  const mq = matchMedia(COARSE);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};

/**
 * True where a finger is the main pointer (phones, tablets). A laptop that also
 * has a touch screen keeps its mouse controls. Known before the first paint.
 */
export const useIsTouch = () => useSyncExternalStore(subscribe, () => matchMedia(COARSE).matches, () => false);
