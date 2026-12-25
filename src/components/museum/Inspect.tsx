"use client";

import { useEffect, useState } from "react";
import type { Artist, Painting } from "@/db/queries";
import { warmImage } from "@/lib/imageQueue";

/**
 * The picture, sharpening in place: the renditions the wall already loaded are
 * there at once and the large file fades in on top.
 */
function Artwork({ painting: p }: { painting: Painting }) {
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const [ratio, setRatio] = useState(p.widthPx && p.heightPx ? p.widthPx / p.heightPx : null);
  const [failed, setFailed] = useState(false);
  const sources = [...new Set([p.imageThumbUrl, p.imageMediumUrl, p.imageLargeUrl])];
  const last = sources[sources.length - 1];
  return (
    <div
      className={`canvas${loaded[last] || failed ? " sharp" : ""}`}
      role="img"
      aria-label={p.title}
      style={{ "--ratio": ratio ?? 0.78, "--natural": `${p.widthPx ?? 1920}px` } as React.CSSProperties}
    >
      {sources.map((src) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          className={loaded[src] ? "in" : ""}
          onLoad={(e) => {
            const { naturalWidth, naturalHeight } = e.currentTarget;
            setRatio((r) => r ?? naturalWidth / naturalHeight);
            setLoaded((l) => ({ ...l, [src]: true }));
          }}
          onError={() => src === last && setFailed(true)}
        />
      ))}
    </div>
  );
}

/** Full-screen look at one painting, with its story. */
export default function Inspect({
  painting,
  artist,
  position,
  upcoming,
  onStep,
  onClose,
}: {
  painting: Painting;
  artist: Artist;
  position: string;
  /** the works one step away, fetched ahead */
  upcoming: (Painting | undefined)[];
  onStep: (d: 1 | -1) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") onClose();
      if (e.code === "ArrowRight") onStep(1);
      if (e.code === "ArrowLeft") onStep(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onStep]);

  const ahead = upcoming.map((p) => p?.imageLargeUrl).join(" ");
  useEffect(() => {
    // give the work being looked at a head start
    const t = setTimeout(() => ahead.split(" ").forEach((url) => warmImage(url)), 900);
    return () => clearTimeout(t);
  }, [ahead]);

  return (
    <div className="inspect" role="dialog" aria-modal="true" aria-label={painting.title}>
      <div className="art">
        <Artwork key={painting.id} painting={painting} />
      </div>
      <div className="panel">
        <div className="panel-bar">
          <button className="icon-btn" onClick={() => onStep(-1)} aria-label="Previous work">←</button>
          <span>{position}</span>
          <button className="icon-btn" onClick={() => onStep(1)} aria-label="Next work">→</button>
          <button className="icon-btn close" onClick={onClose} aria-label="Back to the gallery" autoFocus>✕</button>
        </div>
        <h2 className="font-display">{painting.title}</h2>
        <div className="year">
          {artist.name}
          {painting.year ? `, ${painting.year}` : ""}
        </div>
        {painting.story ? (
          <p>{painting.story}</p>
        ) : (
          <p>
            One of the lesser-known works in the {artist.name} gallery. These change every week, so
            there is something new to find on your next visit.
          </p>
        )}
        {painting.funFact && (
          <>
            <h3>Worth knowing</h3>
            <p>{painting.funFact}</p>
          </>
        )}
        {painting.commonsUrl && (
          <p className="source">
            <a href={painting.commonsUrl} target="_blank" rel="noreferrer">
              Image source: Wikimedia Commons
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
