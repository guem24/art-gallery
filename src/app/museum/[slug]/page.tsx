import { notFound } from "next/navigation";
import { getArtistBySlug, getWeeklyPaintingsForArtist } from "@/db/queries";
import Museum from "@/components/museum/Museum";

export const dynamic = "force-dynamic";

export default async function MuseumPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const found = await getArtistBySlug(slug);
  if (!found) notFound();
  const weekly = await getWeeklyPaintingsForArtist(found.artist.id);
  return <Museum artist={found.artist} period={found.period} paintings={weekly} />;
}
