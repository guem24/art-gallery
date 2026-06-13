import { NextResponse } from "next/server";
import { getArtistBySlug, getWeeklyPaintingsForArtist } from "@/db/queries";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const found = await getArtistBySlug(slug);
  if (!found) return NextResponse.json({ error: "not found" }, { status: 404 });
  const data = await getWeeklyPaintingsForArtist(found.artist.id);
  return NextResponse.json(data);
}
