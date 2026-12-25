/**
 * Keeps the galleries free of empty frames. Images on Wikimedia Commons get
 * renamed (links are repaired) or deleted, mostly for copyright reasons (the
 * painting is removed).
 *
 *   npx tsx scripts/prune-images.ts            list what would change
 *   npx tsx scripts/prune-images.ts --apply    back up and change it
 *
 * Commons limits how fast it answers, so a run takes a few minutes.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { writeFileSync } from "node:fs";

const API = "https://commons.wikimedia.org/w/api.php";
const BATCH = 50;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The Commons file name inside an upload.wikimedia.org URL. */
function fileName(url: string) {
  const m = url.match(/\/commons\/(?:thumb\/)?\w\/\w\w\/([^/?]+)/);
  return m && decodeURIComponent(m[1]).replace(/_/g, " ");
}

interface Page {
  title: string;
  missing?: boolean;
  imageinfo?: { mime: string; url: string }[];
}

async function lookup(names: string[]) {
  const body = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", redirects: "1",
    prop: "imageinfo", iiprop: "mime|url", titles: names.map((n) => `File:${n}`).join("|"),
  });
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(API, { method: "POST", body, headers: { "User-Agent": "image-audit/1.0" } });
    if (res.ok) {
      const { query } = (await res.json()) as {
        query: { pages: Page[]; normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[] };
      };
      const alias = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((a) => [a.from, a.to]));
      const pages = new Map(query.pages.map((p) => [p.title, p]));
      return (name: string) => {
        let title = `File:${name}`;
        while (alias.has(title)) title = alias.get(title)!;
        return pages.get(title);
      };
    }
    await sleep((Number(res.headers.get("retry-after")) || 2 ** attempt) * 1000);
  }
  throw new Error("Commons keeps refusing; try again later");
}

/** Points a stored original or thumbnail URL at the file's new name. */
function moveUrl(url: string, fileUrl: string) {
  const to = fileUrl.match(/\/commons\/(\w\/\w\w)\/([^/?]+)/);
  if (!to) return url;
  const [, dir, file] = to;
  return url
    .replace(/(\/commons\/(?:thumb\/)?)\w\/\w\w\/[^/?]+/, (_, head: string) => `${head}${dir}/${file}`)
    .replace(/(\/(?:lossy-page1-)?\d+px-)[^/?]+$/, (_, head: string) => `${head}${file}`);
}

async function main() {
  const { db } = await import("../src/db");
  const { artists, paintings } = await import("../src/db/schema");
  const { eq, inArray } = await import("drizzle-orm");
  const rows = await db
    .select({ painting: paintings, artist: artists.slug })
    .from(paintings)
    .innerJoin(artists, eq(paintings.artistId, artists.id));

  const gone: typeof rows = [];
  const moved: { row: (typeof rows)[number]; url: string }[] = [];
  let unknown = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH).map((r) => ({ r, name: fileName(r.painting.imageMediumUrl) }));
    const find = await lookup([...new Set(batch.flatMap((b) => b.name ?? []))]);
    for (const { r, name } of batch) {
      const page = name ? find(name) : undefined;
      // only a clear "missing" from Commons counts; anything unclear is kept
      if (!page) {
        unknown++;
        console.log(`unclear  ${r.artist}: ${r.painting.title} | ${name}`);
      } else if (page.missing || (page.imageinfo && !page.imageinfo[0]?.mime.startsWith("image/"))) {
        gone.push(r);
        console.log(`gone     ${r.artist}: ${r.painting.title} (${page.imageinfo?.[0]?.mime ?? "deleted"})`);
      } else if (page.imageinfo && page.title.slice(5) !== name![0].toUpperCase() + name!.slice(1)) {
        moved.push({ row: r, url: page.imageinfo[0].url });
        console.log(`renamed  ${r.artist}: ${r.painting.title} -> ${page.title}`);
      }
    }
    await sleep(1500);
  }
  console.log(`${rows.length} paintings, ${gone.length} without an image, ${moved.length} renamed, ${unknown} unclear`);

  if (!process.argv.includes("--apply") || gone.length + moved.length === 0) return;
  const backup = `scripts/pruned-${new Date().toISOString().slice(0, 10)}.json`;
  writeFileSync(backup, JSON.stringify({ gone, moved: moved.map((m) => m.row) }, null, 2));
  for (const { row, url } of moved) {
    const { id, imageThumbUrl, imageMediumUrl, imageLargeUrl } = row.painting;
    await db
      .update(paintings)
      .set({
        imageThumbUrl: moveUrl(imageThumbUrl, url),
        imageMediumUrl: moveUrl(imageMediumUrl, url),
        imageLargeUrl: moveUrl(imageLargeUrl, url),
      })
      .where(eq(paintings.id, id));
  }
  if (gone.length) await db.delete(paintings).where(inArray(paintings.id, gone.map((g) => g.painting.id)));
  console.log(`deleted ${gone.length}, repaired ${moved.length}; backup in ${backup}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
