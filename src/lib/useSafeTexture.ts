"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { enqueue } from "./imageQueue";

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
 * Loads an image as a texture via fetch + 2D canvas. Avoids the crossOrigin
 * <img> cache pitfalls of THREE.TextureLoader AND the silent blank-texture
 * quirks some browsers have when uploading ImageBitmaps directly to WebGL.
 */
async function loadTexture(url: string, signal: AbortSignal): Promise<THREE.Texture> {
  let texture: THREE.Texture;
  try {
    const blob = await (await fetchPatiently(url, signal)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
    bitmap.close();
    texture = new THREE.CanvasTexture(canvas);
  } catch (e) {
    if (signal.aborted) throw e;
    console.warn(`texture load failed, trying the classic loader: ${url}`, e);
    texture = await new THREE.TextureLoader().setCrossOrigin("anonymous").loadAsync(url);
  }
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Every preview goes before the first full-size picture. */
export const FULL_SIZE = 1000;

/**
 * A remote picture that appears early and sharpens later: the small `preview`
 * first, then `url`. `rank` says how much the visitor needs it right now
 * (lower = sooner) and may change while the picture waits.
 */
export function useSafeTexture(url: string, preview: string, rank: () => number) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const [failed, setFailed] = useState(false);
  const rankRef = useRef(rank);
  rankRef.current = rank;

  useEffect(() => {
    const abort = new AbortController();
    let current: THREE.Texture | null = null;
    let sharp = false;

    const show = (t: THREE.Texture) => {
      if (abort.signal.aborted) return t.dispose();
      current?.dispose();
      current = t;
      setTex(t);
    };
    const leave: (() => void)[] = [];
    if (preview !== url)
      leave.push(
        enqueue({
          rank: () => rankRef.current(),
          run: () => loadTexture(preview, abort.signal).then((t) => (sharp ? t.dispose() : show(t)), () => {}),
        })
      );
    leave.push(
      enqueue({
        rank: () => rankRef.current() + (preview === url ? 0 : FULL_SIZE),
        run: () =>
          loadTexture(url, abort.signal).then(
            (t) => {
              sharp = true;
              show(t);
            },
            // a preview is still better than an empty frame
            () => void (!abort.signal.aborted && !current && setFailed(true))
          ),
      })
    );

    return () => {
      leave.forEach((f) => f());
      abort.abort();
      current?.dispose();
    };
  }, [url, preview]);

  return { tex, failed };
}
