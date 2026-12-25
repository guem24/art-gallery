"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";

const RETRIES = 4;

/** Wikimedia answers bursts of requests with 429; wait and ask again. */
async function fetchPatiently(url: string, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { mode: "cors", signal });
    if (res.ok) return res;
    if ((res.status !== 429 && res.status < 500) || attempt >= RETRIES) throw new Error(`HTTP ${res.status}`);
    const asked = Number(res.headers.get("retry-after")) * 1000;
    await new Promise((r) => setTimeout(r, asked || 700 * 2 ** attempt + Math.random() * 400));
  }
}

/**
 * Loads a remote image as a texture via fetch + 2D canvas. Avoids the
 * crossOrigin <img> cache pitfalls of THREE.TextureLoader AND the silent
 * blank-texture quirks some browsers have when uploading ImageBitmaps
 * directly to WebGL.
 */
export function useSafeTexture(url: string | null | undefined) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    const abort = new AbortController();
    let texture: THREE.Texture | null = null;

    (async () => {
      try {
        const res = await fetchPatiently(url, abort.signal);
        const blob = await res.blob();
        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
        bitmap.close();
        if (!alive) return;
        texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        setTex(texture);
      } catch (e) {
        if (!alive) return;
        console.warn(`texture load failed: ${url}`, e);
        // fallback: classic loader
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin("anonymous");
        loader.load(url, (t) => {
          if (!alive) return;
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 8;
          texture = t;
          setTex(t);
        }, undefined, () => alive && setFailed(true));
      }
    })();

    return () => {
      alive = false;
      abort.abort();
      texture?.dispose();
    };
  }, [url]);

  return { tex, failed };
}
