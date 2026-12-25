import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getArtistBySlug, getArtistSlugs, getNeighbours, getWeeklyPaintingsForArtist } from "@/db/queries";
import Museum from "@/components/museum/Museum";

// built ahead so a gallery opens without waiting for the database; refreshed
// hourly because the lesser-known works change every week
export const revalidate = 3600;
export const generateStaticParams = async () => (await getArtistSlugs()).map((slug) => ({ slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await getArtistBySlug((await params).slug);
  return found ? { title: `${found.artist.name} - The Infinite Museum` } : {};
}

export default async function MuseumPage({ params }: Props) {
  const { slug } = await params;
  const found = await getArtistBySlug(slug);
  if (!found) notFound();
  const [weekly, neighbours] = await Promise.all([
    getWeeklyPaintingsForArtist(found.artist.id),
    getNeighbours(slug),
  ]);
  return <Museum key={slug} artist={found.artist} period={found.period} paintings={weekly} neighbours={neighbours} />;
}
