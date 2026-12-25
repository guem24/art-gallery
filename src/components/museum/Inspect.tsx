"use client";

import { useEffect } from "react";
import type { Artist, Painting } from "@/db/queries";

/** Full-screen look at one painting, with its story. */
export default function Inspect({
  painting,
  artist,
  position,
  onStep,
  onClose,
}: {
  painting: Painting;
  artist: Artist;
  position: string;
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

  return (
    <div className="inspect" role="dialog" aria-modal="true" aria-label={painting.title}>
      <div className="art">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={painting.id} src={painting.imageLargeUrl} alt={painting.title} />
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
