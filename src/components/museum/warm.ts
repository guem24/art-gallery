import { epochFor } from "./epochs";
import { surfaceUrls } from "./engine/Shell";

const done = new Set<string>();

/** Downloads an epoch's walls and floor ahead of the visit, at low priority. */
export function warmEpoch(period: string) {
  if (done.has(period)) return;
  done.add(period);
  // plain requests: a room that opens while <link rel="prefetch"> is still
  // busy with the same file gets a network error in Chrome
  for (const url of surfaceUrls(epochFor(period)))
    fetch(url, { priority: "low" }).then((r) => r.blob()).catch(() => done.delete(period));
}
