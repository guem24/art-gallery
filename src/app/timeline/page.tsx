import { getPeriodsWithArtists } from "@/db/queries";
import Timeline from "@/components/timeline/Timeline";

export const revalidate = 3600;

export default async function TimelinePage() {
  const periods = await getPeriodsWithArtists();
  return <Timeline periods={periods} />;
}
