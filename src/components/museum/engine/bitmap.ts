import { useLoader } from "@react-three/fiber";
import * as THREE from "three";

/** Safari before 17 and old Firefox draw flipped or blank bitmaps. */
function bitmapsWork() {
  const ua = navigator.userAgent;
  const safari = /^((?!chrome|android).)*safari/i.test(ua) ? Number(ua.match(/Version\/(\d+)/)?.[1] ?? 0) : null;
  const firefox = Number(ua.match(/Firefox\/(\d+)/)?.[1] ?? NaN);
  return typeof createImageBitmap === "function" && (safari === null || safari >= 17) && !(firefox < 98);
}

/**
 * Loads textures as bitmaps, which the browser decodes in the background. A
 * plain image is decoded during its first draw and stops the page meanwhile.
 */
class BitmapTextureLoader extends THREE.Loader<THREE.Texture> {
  load(url: string, onLoad: (t: THREE.Texture) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const classic = () => void new THREE.TextureLoader(this.manager).load(url, onLoad, onProgress, onError);
    if (!bitmapsWork()) return classic();
    new THREE.ImageBitmapLoader(this.manager)
      .setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" })
      .load(
        url,
        (bitmap) => {
          const t = new THREE.Texture(bitmap);
          t.flipY = false; // already done while decoding
          t.needsUpdate = true;
          onLoad(t);
        },
        onProgress,
        classic // a second chance, the other way
      );
  }
}

export const useBitmapTextures = (urls: string[]) => useLoader(BitmapTextureLoader, urls);
export const useBitmapTexture = (url: string) => useLoader(BitmapTextureLoader, url);
