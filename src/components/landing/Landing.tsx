"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/** The front door: a real view into one of the galleries. */
export default function Landing({ slugs }: { slugs: string[] }) {
  const view = useRef<HTMLImageElement>(null);

  // drawn in the browser: the page itself is the same for everyone
  const [surprise, setSurprise] = useState(slugs[0]);
  useEffect(() => setSurprise(slugs[Math.floor(Math.random() * slugs.length)]), [slugs]);

  // the room shifts slightly with the pointer, like leaning to look inside
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)").matches) return;
    let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
    const move = (e: PointerEvent) => {
      tx = (0.5 - e.clientX / innerWidth) * 2.4;
      ty = (0.5 - e.clientY / innerHeight) * 1.6;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const tick = () => {
      x += (tx - x) * 0.06;
      y += (ty - y) * 0.06;
      if (view.current) view.current.style.transform = `translate(${x}%, ${y}%)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.01 ? requestAnimationFrame(tick) : 0;
    };
    addEventListener("pointermove", move);
    return () => {
      removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <main className="entrance">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={view} className="entrance-view" src="/epochs/neoclassicism.webp" alt="" />
      <Link className="credits-link" href="/credits">Credits</Link>
      <div className="entrance-body">
        <h1 className="font-display">The Infinite Museum</h1>
        <p>
          Walk through nine centuries of painting. Every epoch has its own building, and every
          artist their own room inside it.
        </p>
        <div className="entrance-actions">
          <Link className="btn primary" href="/timeline">Choose an epoch</Link>
          {surprise && <Link className="btn" href={`/museum/${surprise}`}>Surprise me</Link>}
        </div>
      </div>
    </main>
  );
}
