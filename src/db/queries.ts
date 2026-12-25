import { cache } from "react";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "./index";
import { artists, paintings, periods } from "./schema";
import { selectWeeklyPaintings } from "@/lib/rotation";
import { previewImageUrl, servedImageUrl } from "@/lib/wikimedia";

export type Period = typeof periods.$inferSelect;
export type Artist = typeof artists.$inferSelect;
export type Painting = typeof paintings.$inferSelect;

export interface PeriodWithArtists extends Period {
  artists: Artist[];
}

export async function getPeriodsWithArtists(): Promise<PeriodWithArtists[]> {
  const [allPeriods, allArtists] = await Promise.all([
    db.select().from(periods).orderBy(asc(periods.startYear)),
    db.select().from(artists).orderBy(asc(artists.activeFrom), asc(artists.id)),
  ]);
  return allPeriods.map((p) => ({
    ...p,
    artists: allArtists.filter((a) => a.periodId === p.id),
  }));
}

/** Cached per request: a gallery needs it for its title and for its content. */
export const getArtistBySlug = cache(async (slug: string) => {
  const rows = await db
    .select({ artist: artists, period: periods })
    .from(artists)
    .innerJoin(periods, eq(artists.periodId, periods.id))
    .where(eq(artists.slug, slug))
    .limit(1);
  return rows[0] ?? null;
});

/** Wikimedia only serves certain thumbnail widths; see servedImageUrl. */
const withServedImages = (p: Painting): Painting => ({
  ...p,
  imageThumbUrl: previewImageUrl(p.imageThumbUrl, p.widthPx),
  imageMediumUrl: servedImageUrl(p.imageMediumUrl),
  imageLargeUrl: servedImageUrl(p.imageLargeUrl, 1920),
});

export async function getWeeklyPaintingsForArtist(artistId: number): Promise<Painting[]> {
  const all = await db.select().from(paintings).where(eq(paintings.artistId, artistId));
  return selectWeeklyPaintings(all, artistId).map(withServedImages);
}

export interface Neighbour {
  slug: string;
  name: string;
  period: string;
}

/** The artists before and after this one, walking through all of art history. */
export async function getNeighbours(slug: string): Promise<{ previous: Neighbour; next: Neighbour }> {
  const all: Neighbour[] = await db
    .select({ slug: artists.slug, name: artists.name, period: periods.name })
    .from(artists)
    .innerJoin(periods, eq(artists.periodId, periods.id))
    .orderBy(asc(periods.startYear), asc(artists.activeFrom), asc(artists.id));
  const i = all.findIndex((a) => a.slug === slug);
  return { previous: all[(i - 1 + all.length) % all.length], next: all[(i + 1) % all.length] };
}

export interface ArtistPreview extends Artist {
  works: Pick<Painting, "id" | "title" | "imageThumbUrl" | "widthPx" | "heightPx">[];
}
export interface PeriodPreview extends Period {
  artists: ArtistPreview[];
}

const PREVIEW_WORKS = 4;

/** Everything the timeline shows: periods, their artists and a few works each. */
export async function getTimeline(): Promise<PeriodPreview[]> {
  const [all, works] = await Promise.all([
    getPeriodsWithArtists(),
    db
      .select({
        id: paintings.id,
        artistId: paintings.artistId,
        title: paintings.title,
        imageThumbUrl: paintings.imageThumbUrl,
        widthPx: paintings.widthPx,
        heightPx: paintings.heightPx,
      })
      .from(paintings)
      .orderBy(desc(paintings.isFamous), asc(paintings.id)),
  ]);
  const byArtist = new Map<number, ArtistPreview["works"]>();
  for (const { artistId, ...w } of works) {
    const list = byArtist.get(artistId) ?? [];
    if (list.length < PREVIEW_WORKS) list.push({ ...w, imageThumbUrl: previewImageUrl(w.imageThumbUrl, w.widthPx) });
    byArtist.set(artistId, list);
  }
  return all.map((p) => ({ ...p, artists: p.artists.map((a) => ({ ...a, works: byArtist.get(a.id) ?? [] })) }));
}

export async function getArtistSlugs(): Promise<string[]> {
  const rows = await db.select({ slug: artists.slug }).from(artists).orderBy(asc(artists.id));
  return rows.map((r) => r.slug);
}
