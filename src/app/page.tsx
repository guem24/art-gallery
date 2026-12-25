import { getRandomArtistSlug } from "@/db/queries";
import Landing from "@/components/landing/Landing";

export const dynamic = "force-dynamic";

export default async function Home() {
  let surpriseSlug: string | null = null;
  try {
    surpriseSlug = await getRandomArtistSlug();
  } catch {
    // DB not seeded yet - landing still renders
  }
  return <Landing surpriseSlug={surpriseSlug} />;
}
