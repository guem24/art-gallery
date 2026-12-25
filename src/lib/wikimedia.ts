/** Thumbnail widths Wikimedia still renders; every other width is an HTTP 400. */
const SERVED = [250, 330, 500, 960, 1280, 1920, 3840];
const nearest = (w: number) => SERVED.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));

/** `head/` + `a/ab/` + file name of an original on Commons. */
const ORIGINAL = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/)(\w\/\w\w\/)([^/]+)$/;

/**
 * Turns a stored image URL into one a browser can load today.
 *  - thumbnails move to the nearest width Wikimedia serves (rows seeded before
 *    the restriction point at 400px and 2200px files)
 *  - original TIFFs, which no browser decodes, become JPEG renditions
 */
export function servedImageUrl(url: string, tiffWidth = 1280): string {
  const original = url.match(ORIGINAL);
  if (original && /\.tiff?$/i.test(original[3])) {
    const [, head, dir, name] = original;
    return `${head}thumb/${dir}${name}/lossy-page1-${tiffWidth}px-${name}.jpg`;
  }
  return url.replace(/(\/thumb\/.*[/-])(\d+)px-/, (_, h: string, width: string) => `${h}${nearest(Number(width))}px-`);
}

const PREVIEW = 330;

/**
 * A small rendition to show while the real one loads. Works narrower than
 * 1280px are stored as originals, which are far too heavy for a preview.
 */
export function previewImageUrl(url: string, width: number | null): string {
  const original = url.match(ORIGINAL);
  // Commons shortens very long file names in thumbnail URLs; those keep the original
  if (original && width && width > PREVIEW && /\.(jpe?g|png)$/i.test(original[3]) && decodeURIComponent(original[3]).length < 150) {
    const [, head, dir, name] = original;
    return `${head}thumb/${dir}${name}/${PREVIEW}px-${name}`;
  }
  return servedImageUrl(url, PREVIEW);
}
