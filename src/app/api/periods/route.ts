import { NextResponse } from "next/server";
import { getPeriodsWithArtists } from "@/db/queries";

export const revalidate = 3600;

export async function GET() {
  const data = await getPeriodsWithArtists();
  return NextResponse.json(data);
}
