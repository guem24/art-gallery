"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";

/**
 * Loads a remote image as a texture via fetch + 2D canvas. Avoids the
 * crossOrigin <img> cache pitfalls of THREE.TextureLoader AND the silent
 * blank-texture quirks some browsers have when uploading ImageBitmaps
 * directly to WebGL.
 */
export function useSafeTexture(url: string | null | undefined) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    let texture: THREE.Texture | null = null;

    (async () => {
      try {
        const res = await fetch(url, { mode: "cors" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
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
        console.warn(`texture load failed: ${url}`, e);
        if (!alive) return;
        // fallback: classic loader
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin("anonymous");
        loader.load(url, (t) => {
          if (!alive) return;
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 8;
          texture = t;
          setTex(t);
        });
      }
    })();

    return () => {
      alive = false;
      texture?.dispose();
    };
  }, [url]);

  return tex;
}
