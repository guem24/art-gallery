import { asc, eq, sql } from "drizzle-orm";
import { db } from "./index";
import { artists, paintings, periods } from "./schema";
import { selectWeeklyPaintings } from "@/lib/rotation";

export type Period = typeof periods.$inferSelect;
export type Artist = typeof artists.$inferSelect;
export type Painting = typeof paintings.$inferSelect;

export interface PeriodWithArtists extends Period {
  artists: Artist[];
}

export async function getPeriodsWithArtists(): Promise<PeriodWithArtists[]> {
  const [allPeriods, allArtists] = await Promise.all([
    db.select().from(periods).orderBy(asc(periods.startYear)),
    db.select().from(artists).orderBy(asc(artists.activeFrom)),
  ]);
  return allPeriods.map((p) => ({
    ...p,
    artists: allArtists.filter((a) => a.periodId === p.id),
  }));
}

export async function getArtistBySlug(slug: string) {
  const rows = await db
    .select({ artist: artists, period: periods })
    .from(artists)
    .innerJoin(periods, eq(artists.periodId, periods.id))
    .where(eq(artists.slug, slug))
    .limit(1);
  return rows[0] ?? null;
}

export async function getWeeklyPaintingsForArtist(artistId: number): Promise<Painting[]> {
  const all = await db.select().from(paintings).where(eq(paintings.artistId, artistId));
  return selectWeeklyPaintings(all, artistId);
}

export async function getRandomArtistSlug(): Promise<string | null> {
  const rows = await db
    .select({ slug: artists.slug })
    .from(artists)
    .orderBy(sql`random()`)
    .limit(1);
  return rows[0]?.slug ?? null;
}
