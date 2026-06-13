"use client";

import { useEffect, useState } from "react";

/** True on touch-primary devices (phones / tablets). Resolves after mount to
 *  avoid an SSR/client hydration mismatch — starts `false` on the server. */
export function useIsTouch() {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    setTouch(
      "ontouchstart" in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia("(pointer: coarse)").matches
    );
  }, []);
  return touch;
}

/** Tracks landscape vs. portrait orientation, updating on rotate/resize. */
export function useIsLandscape() {
  const [landscape, setLandscape] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(orientation: landscape)");
    const update = () => setLandscape(mq.matches);
    update();
    mq.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      mq.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return landscape;
}
