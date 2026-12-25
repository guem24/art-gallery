/** Thumbnail widths Wikimedia still renders; every other width is an HTTP 400. */
const SERVED = [250, 330, 500, 960, 1280, 1920, 3840];
const nearest = (w: number) => SERVED.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));

/**
 * Turns a stored image URL into one a browser can load today.
 *  - thumbnails move to the nearest width Wikimedia serves (rows seeded before
 *    the restriction point at 400px and 2200px files)
 *  - original TIFFs, which no browser decodes, become JPEG renditions
 */
export function servedImageUrl(url: string, tiffWidth = 1280): string {
  const tiff = url.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/)(\w\/\w\w\/)([^/]+\.tiff?)$/i);
  if (tiff) return `${tiff[1]}thumb/${tiff[2]}${tiff[3]}/lossy-page1-${tiffWidth}px-${tiff[3]}.jpg`;
  return url.replace(/(\/thumb\/.*[/-])(\d+)px-/, (_, head: string, width: string) => `${head}${nearest(Number(width))}px-`);
}
