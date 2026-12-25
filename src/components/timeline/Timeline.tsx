"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ArtistPreview, PeriodPreview } from "@/db/queries";

const FROM = 1120;
const TO = 2030;
const pct = (year: number) => ((year - FROM) / (TO - FROM)) * 100;
const until = (year: number | null) => (year === null || year >= 2026 ? "today" : String(year));

/** Stacks overlapping periods so every one stays visible on the ruler. */
function lanes(periods: PeriodPreview[]) {
  const ends: number[] = [];
  return periods.map((p) => {
    let lane = ends.findIndex((end) => p.startYear >= end + 3);
    if (lane < 0) lane = ends.length;
    ends[lane] = p.endYear;
    return lane;
  });
}

const sentences = (text: string, n: number) => (text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text]).slice(0, n).join("").trim();

function ArtistDetail({ artist, pictures }: { artist: ArtistPreview; pictures: boolean }) {
  return (
    <div className="artist-detail">
      <div>
        <p className="life">
          {artist.name}, {artist.birthYear ?? "?"} to {until(artist.deathYear)}
        </p>
        <p>{artist.bio}</p>
        <Link className="btn primary" href={`/museum/${artist.slug}`}>
          Enter the {artist.name} gallery
        </Link>
      </div>
      <div className="works" aria-hidden>
        {pictures && artist.works.slice(0, 3).map((w) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={w.id} src={w.imageThumbUrl} alt="" title={w.title} loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} />
        ))}
      </div>
    </div>
  );
}

/**
 * The timeline is an enfilade: one doorway per epoch, each showing the real
 * gallery behind it. Opening one squeezes the others aside, and the ruler
 * underneath keeps the true distances in time.
 */
export default function Timeline({ periods }: { periods: PeriodPreview[] }) {
  const [open, setOpen] = useState(0);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [visited, setVisited] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => setVisited((v) => (v.has(open) ? v : new Set(v).add(open))), [open]);
  const strip = useRef<HTMLDivElement>(null);
  const lane = useMemo(() => lanes(periods), [periods]);

  const artistOf = useCallback(
    (p: PeriodPreview) => p.artists.find((a) => a.slug === chosen[p.slug]) ?? p.artists[0],
    [chosen]
  );

  /** On small screens the rooms are a carousel: scroll instead of unfolding. */
  const reveal = useCallback((i: number, behavior: ScrollBehavior = "smooth") => {
    const el = strip.current;
    const room = el?.children[i] as HTMLElement | undefined;
    if (el && room && el.scrollWidth > el.clientWidth + 1)
      el.scrollTo({ left: room.offsetLeft - (el.clientWidth - room.offsetWidth) / 2, behavior });
  }, []);

  const go = useCallback(
    (i: number, behavior?: ScrollBehavior) => {
      const n = Math.max(0, Math.min(periods.length - 1, i));
      moved.current = true;
      setOpen(n);
      reveal(n, behavior);
    },
    [periods.length, reveal]
  );

  // coming back from a gallery reopens its epoch and artist, before the first paint
  useLayoutEffect(() => {
    const at = new URLSearchParams(location.search).get("at");
    const i = periods.findIndex((p) => p.artists.some((a) => a.slug === at));
    if (!at || i < 0) return;
    setChosen({ [periods[i].slug]: at });
    setOpen(i);
    reveal(i, "instant");
  }, [periods, reveal]);

  // the address remembers the place, so the browser's Back button returns to it
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    const slug = artistOf(periods[open])?.slug;
    if (slug) history.replaceState(null, "", `?at=${slug}`);
  }, [open, periods, artistOf]);

  // get the open epoch's building ready while the visitor chooses an artist
  const openSlug = periods[open]?.slug;
  useEffect(() => {
    if (!openSlug) return;
    const t = setTimeout(() => void import("../museum/warm").then((m) => m.warmEpoch(openSlug)), 700);
    return () => clearTimeout(t);
  }, [openSlug]);

  // where the artists are a scrolling row, keep the chosen one visible
  useEffect(() => {
    const pill = strip.current?.children[open]?.querySelector<HTMLElement>('.artist[aria-pressed="true"]');
    const row = pill?.parentElement;
    if (pill && row && row.scrollWidth > row.clientWidth + 1)
      row.scrollBy({ left: pill.getBoundingClientRect().left - row.getBoundingClientRect().left - 40 });
  }, [open, chosen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // Cmd+arrow is the browser's Back
      if (e.key === "ArrowRight") go(open + 1);
      if (e.key === "ArrowLeft") go(open - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  // rotating or resizing changes the card widths: keep the open epoch in view
  const current = useRef(open);
  current.current = open;
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (w === width) return;
      width = w;
      reveal(current.current, "instant");
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [reveal]);

  const choose = (p: PeriodPreview, a: ArtistPreview) => {
    moved.current = true;
    setChosen((c) => ({ ...c, [p.slug]: a.slug }));
  };

  // one flick of the wheel = one epoch
  const wheel = useRef({ sum: 0, last: 0, moved: 0 });
  const onWheel = (e: React.WheelEvent) => {
    const el = strip.current!;
    if (el.scrollWidth > el.clientWidth + 1) return; // native scrolling
    const w = wheel.current;
    const now = performance.now();
    if (now - w.last > 180) w.sum = 0;
    w.last = now;
    w.sum += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(w.sum) < 40 || now - w.moved < 420) return;
    w.moved = now;
    go(open + Math.sign(w.sum));
    w.sum = 0;
  };

  const onScroll = () => {
    const el = strip.current!;
    if (el.scrollWidth <= el.clientWidth + 1) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    const i = Array.from(el.children).findIndex((c) => (c as HTMLElement).offsetLeft + (c as HTMLElement).offsetWidth > mid);
    if (i >= 0 && i !== open) {
      moved.current = true;
      setOpen(i);
    }
  };

  if (!periods.length) {
    return (
      <main className="tl">
        <div className="tl-head">
          <p style={{ display: "block" }}>The museum is empty. Run npm run db:seed to hang the paintings.</p>
        </div>
      </main>
    );
  }

  // pictures of the other epochs would keep the chosen gallery waiting
  const near = (i: number) => Math.abs(i - open) <= 1 || visited.has(i);
  const period = periods[open];
  const artist = artistOf(period);

  return (
    <main className="tl">
      <header className="tl-head">
        <Link href="/" className="font-display">The Infinite Museum</Link>
        <p>Pick an epoch, then an artist. Scroll or use the arrow keys to move through time.</p>
      </header>

      <div className="rooms" ref={strip} onWheel={onWheel} onScroll={onScroll}>
        {periods.map((p, i) => {
          const shown = artistOf(p);
          return (
            <section key={p.id} className={`room${i === open ? " open" : ""}`} aria-label={p.name} style={{ "--accent": p.accentColor } as React.CSSProperties}>
              <div className="room-view">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/epochs/small/${p.slug}.webp`} alt="" fetchPriority="low" />
                {near(i) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/epochs/${p.slug}.webp`} alt="" fetchPriority={i === open ? "high" : "low"} />
                )}
              </div>
              <button className="room-tab" onClick={() => go(i)} aria-label={`Open ${p.name}, ${p.startYear} to ${until(p.endYear)}`}>
                <b>{p.name}</b>
                <span>{p.startYear}</span>
              </button>
              <div className="room-body">
                <div className="room-title">
                  <p className="when">{p.startYear} to {until(p.endYear)}</p>
                  <h2 className="font-display">{p.name}</h2>
                  <p>{sentences(p.description, 2)}</p>
                </div>
                <div className="artists" role="group" aria-label={`Artists of ${p.name}`}>
                  {p.artists.map((a) => (
                    <button key={a.id} className="artist" aria-pressed={a === shown} onClick={() => choose(p, a)}>
                      {a.portraitUrl && near(i) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.portraitUrl} alt="" loading="lazy" />
                      ) : (
                        <i>{a.name[0]}</i>
                      )}
                      {a.name}
                    </button>
                  ))}
                </div>
                {shown && <ArtistDetail artist={shown} pictures={near(i)} />}
              </div>
            </section>
          );
        })}
      </div>

      <nav className="ruler" aria-label="Epochs to scale">
        {periods.map((p, i) => (
          <button
            key={p.id}
            className={`ruler-span${i === open ? " on" : ""}`}
            title={`${p.name}, ${p.startYear} to ${until(p.endYear)}`}
            aria-label={p.name}
            aria-current={i === open}
            onClick={() => go(i)}
            style={{ left: `${pct(p.startYear)}%`, width: `${pct(p.endYear) - pct(p.startYear)}%`, top: lane[i] * 20, "--accent": p.accentColor } as React.CSSProperties}
          />
        ))}
        {artist?.birthYear && (
          <div
            className="ruler-life"
            title={`The life of ${artist.name}`}
            style={{ left: `${pct(artist.birthYear)}%`, width: `${pct(artist.deathYear ?? 2026) - pct(artist.birthYear)}%` }}
          />
        )}
        {Array.from({ length: 9 }, (_, i) => 1200 + i * 100).map((y) => (
          <span key={y} className="ruler-tick" style={{ left: `${pct(y)}%` }}>{y}</span>
        ))}
      </nav>
    </main>
  );
}
