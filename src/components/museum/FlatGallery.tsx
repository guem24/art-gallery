"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { Artist, Neighbour, Painting, Period } from "@/db/queries";

let supported: boolean | undefined;
function hasWebGL() {
  if (supported === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2");
    supported = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return supported;
}
const never = () => () => {};

/** Whether this browser can draw the 3D rooms at all. */
export const useWebGL = () => useSyncExternalStore(never, hasWebGL, () => true);

/** The same collection as a page, for browsers that cannot show the 3D room. */
export default function FlatGallery({
  artist,
  period,
  works,
  hrefs,
  neighbours,
  onOpen,
}: {
  artist: Artist;
  period: Period;
  works: Painting[];
  hrefs: Record<"timeline" | "previous" | "next", string>;
  neighbours: { previous: Neighbour; next: Neighbour };
  onOpen: (p: Painting) => void;
}) {
  return (
    <main className="flat">
      <div className="flat-inner">
        <p className="flat-note">The 3D gallery could not be shown here, so these are the paintings on their own.</p>
        <h1 className="font-display">{artist.name}</h1>
        <p>{period.name}. {artist.bio}</p>
        <ul>
          {works.map((p) => (
            <li key={p.id}>
              <button onClick={() => onOpen(p)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.imageMediumUrl} alt="" loading="lazy" />
                <span>{p.title}</span>
              </button>
            </li>
          ))}
        </ul>
        <nav>
          <Link href={hrefs.previous}>← {neighbours.previous.name}</Link>
          <Link href={hrefs.timeline}>Timeline</Link>
          <Link href={hrefs.next}>{neighbours.next.name} →</Link>
        </nav>
      </div>
    </main>
  );
}
