import { getArtistSlugs } from "@/db/queries";
import Landing from "@/components/landing/Landing";

export const revalidate = 3600;

export default async function Home() {
  let slugs: string[] = [];
  try {
    slugs = await getArtistSlugs();
  } catch {
    // DB not seeded yet - landing still renders
  }
  return <Landing slugs={slugs} />;
}
