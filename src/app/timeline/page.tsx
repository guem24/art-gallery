import type { Metadata } from "next";
import { getTimeline } from "@/db/queries";
import Timeline from "@/components/timeline/Timeline";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Timeline - The Infinite Museum" };

export default async function TimelinePage() {
  return <Timeline periods={await getTimeline()} />;
}
