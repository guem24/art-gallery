/**
 * Seeds Neon Postgres with art history data pulled exclusively from
 * Wikipedia (REST API), Wikidata (SPARQL) and Wikimedia Commons (imageinfo).
 * Re-runnable: all writes are upserts.
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { periods, artists, paintings } from "../src/db/schema";

const db = drizzle(neon(process.env.DATABASE_URL!));

const UA = "ArtHistoryMuseum/1.0 (educational personal project)";
const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";

interface PeriodSpec {
  slug: string;
  name: string;
  wikiTitle: string;
  startYear: number;
  endYear: number;
  accentColor: string;
  artistTitles: string[];
}

const PERIOD_SPECS: PeriodSpec[] = [
  {
    slug: "medieval-gothic", name: "Medieval & Gothic", wikiTitle: "Gothic art",
    startYear: 1140, endYear: 1400, accentColor: "#8a6d3b",
    artistTitles: ["Giotto", "Duccio", "Cimabue", "Simone Martini"],
  },
  {
    slug: "renaissance", name: "Renaissance", wikiTitle: "Renaissance art",
    startYear: 1400, endYear: 1530, accentColor: "#b08d57",
    artistTitles: ["Leonardo da Vinci", "Michelangelo", "Raphael", "Sandro Botticelli", "Titian"],
  },
  {
    slug: "baroque", name: "Baroque", wikiTitle: "Baroque painting",
    startYear: 1590, endYear: 1720, accentColor: "#7b1e26",
    artistTitles: ["Caravaggio", "Rembrandt", "Peter Paul Rubens", "Diego Velázquez", "Johannes Vermeer", "Artemisia Gentileschi"],
  },
  {
    slug: "rococo", name: "Rococo", wikiTitle: "Rococo",
    startYear: 1700, endYear: 1780, accentColor: "#d4a5a5",
    artistTitles: ["Jean-Antoine Watteau", "François Boucher", "Jean-Honoré Fragonard", "Élisabeth Vigée Le Brun"],
  },
  {
    slug: "neoclassicism", name: "Neoclassicism", wikiTitle: "Neoclassicism",
    startYear: 1760, endYear: 1830, accentColor: "#9db4c0",
    artistTitles: ["Jacques-Louis David", "Jean-Auguste-Dominique Ingres", "Angelica Kauffman", "Benjamin West"],
  },
  {
    slug: "romanticism", name: "Romanticism", wikiTitle: "Romanticism",
    startYear: 1780, endYear: 1850, accentColor: "#5e548e",
    artistTitles: ["Francisco Goya", "Caspar David Friedrich", "Eugène Delacroix", "J. M. W. Turner", "Théodore Géricault"],
  },
  {
    slug: "realism", name: "Realism", wikiTitle: "Realism (art movement)",
    startYear: 1840, endYear: 1880, accentColor: "#6b705c",
    artistTitles: ["Gustave Courbet", "Jean-François Millet", "Honoré Daumier", "Rosa Bonheur", "Winslow Homer"],
  },
  {
    slug: "impressionism", name: "Impressionism", wikiTitle: "Impressionism",
    startYear: 1860, endYear: 1890, accentColor: "#83c5be",
    artistTitles: ["Claude Monet", "Pierre-Auguste Renoir", "Edgar Degas", "Berthe Morisot", "Camille Pissarro", "Mary Cassatt"],
  },
  {
    slug: "post-impressionism", name: "Post-Impressionism", wikiTitle: "Post-Impressionism",
    startYear: 1885, endYear: 1910, accentColor: "#e9c46a",
    artistTitles: ["Vincent van Gogh", "Paul Cézanne", "Paul Gauguin", "Georges Seurat", "Henri de Toulouse-Lautrec"],
  },
  {
    slug: "expressionism", name: "Expressionism", wikiTitle: "Expressionism",
    startYear: 1905, endYear: 1935, accentColor: "#e76f51",
    artistTitles: ["Edvard Munch", "Ernst Ludwig Kirchner", "Egon Schiele", "Wassily Kandinsky", "Franz Marc", "Gustav Klimt"],
  },
  {
    slug: "surrealism", name: "Surrealism", wikiTitle: "Surrealism",
    startYear: 1920, endYear: 1955, accentColor: "#9b5de5",
    artistTitles: ["Salvador Dalí", "René Magritte", "Max Ernst", "Frida Kahlo", "Joan Miró", "Paul Klee", "Giorgio de Chirico"],
  },
  {
    slug: "abstract-expressionism", name: "Abstract Expressionism", wikiTitle: "Abstract expressionism",
    startYear: 1943, endYear: 1965, accentColor: "#f15bb5",
    artistTitles: ["Jackson Pollock", "Mark Rothko", "Willem de Kooning", "Lee Krasner", "Arshile Gorky"],
  },
  {
    slug: "pop-art", name: "Pop Art", wikiTitle: "Pop art",
    startYear: 1955, endYear: 1975, accentColor: "#00bbf9",
    artistTitles: ["Andy Warhol", "Roy Lichtenstein", "Jasper Johns", "Robert Rauschenberg", "Keith Haring", "Robert Indiana", "Niki de Saint Phalle", "Claes Oldenburg"],
  },
  {
    slug: "contemporary-african", name: "Contemporary African Art", wikiTitle: "Contemporary African art",
    startYear: 1957, endYear: 2026, accentColor: "#00f5d4",
    artistTitles: ["El Anatsui", "Ben Enwonwu", "Chéri Samba", "William Kentridge", "Julie Mehretu", "Kehinde Wiley", "Wangechi Mutu", "Yinka Shonibare"],
  },
];

const MIN_PAINTINGS_KEEP = 4;
const TARGET_PAINTINGS = 8;
const MAX_PAINTINGS = 24;

function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url: string, attempt = 1): Promise<any> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
  });
  if (!res.ok) {
    if ((res.status === 429 || res.status >= 500) && attempt <= 7) {
      await sleep(2500 * attempt);
      return fetchJson(url, attempt + 1);
    }
    throw new Error(`HTTP ${res.status} for ${url.slice(0, 120)}`);
  }
  return res.json();
}

async function wikiSummary(title: string): Promise<any | null> {
  try {
    const json = await fetchJson(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}?redirect=true`
    );
    await sleep(150);
    return json;
  } catch (e) {
    console.warn(`    (summary failed for "${title}": ${(e as Error).message})`);
    return null;
  }
}

async function sparql(query: string): Promise<any[]> {
  const json = await fetchJson(
    `${SPARQL_ENDPOINT}?query=${encodeURIComponent(query)}&format=json`
  );
  await sleep(400);
  return json.results.bindings;
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .match(/[^.!?]+[.!?]+(\s|$)/g)
    ?.map((s) => s.trim()) ?? [text];
}

function qidFromUri(uri: string): string {
  return uri.split("/").pop()!;
}

function fileNameFromImageUri(uri: string): string {
  const raw = uri.split("/Special:FilePath/").pop()!;
  return decodeURIComponent(raw).replace(/_/g, " ");
}

interface CommonsInfo {
  url: string;
  thumb: string;
  medium: string;
  large: string;
  width: number;
  height: number;
}

/** Batch-resolve Commons file info: direct upload.wikimedia.org URLs at 3 sizes + dimensions. */
async function commonsImageInfo(fileNames: string[]): Promise<Map<string, CommonsInfo>> {
  const out = new Map<string, CommonsInfo>();
  for (let i = 0; i < fileNames.length; i += 40) {
    const batch = fileNames.slice(i, i + 40);
    const titles = batch.map((f) => `File:${f}`).join("|");
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*` +
      `&prop=imageinfo&iiprop=url%7Csize&iiurlwidth=1280&redirects=1` +
      `&titles=${encodeURIComponent(titles)}`;
    const json = await fetchJson(url);
    const normalized = new Map<string, string>();
    for (const n of json.query?.normalized ?? []) normalized.set(n.to, n.from);
    for (const page of Object.values<any>(json.query?.pages ?? {})) {
      const info = page.imageinfo?.[0];
      if (!info?.url || !info.width) continue;
      const thumb1280: string = info.thumburl ?? info.url;
      const canScale = thumb1280.includes("/thumb/") && /\/1280px-/.test(thumb1280);
      const sized = (w: number) =>
        w >= info.width || !canScale
          ? info.url
          : thumb1280.replace(/\/1280px-/, `/${w}px-`);
      const entry: CommonsInfo = {
        url: info.url,
        thumb: sized(400),
        medium: canScale && info.width > 1280 ? thumb1280 : info.url,
        large: sized(2200),
        width: info.width,
        height: info.height,
      };
      const origTitle = normalized.get(page.title) ?? page.title;
      out.set(origTitle.replace(/^File:/, "").replace(/_/g, " "), entry);
      out.set(page.title.replace(/^File:/, "").replace(/_/g, " "), entry);
    }
    await sleep(300);
  }
  return out;
}

interface WorkRow {
  qid: string;
  title: string;
  imageFile: string;
  year: string | null;
  articleTitle: string | null;
}

function titleFromFileName(file: string, artistName: string): string {
  let t = file.replace(/\.[a-z]+$/i, "").replace(/_/g, " ");
  const esc = artistName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  t = t.replace(new RegExp(`\\b(by\\s+)?${esc}\\b`, "ig"), "");
  t = t.replace(/\b(Google Art Project|WGA ?\d+|MET DT\d+|MET \d+|crop(ped)?|detail|\d{4,}px)\b/gi, "");
  t = t.replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").replace(/^[\s\-–—,.:]+|[\s\-–—,.:]+$/g, "");
  return t.length >= 3 ? t : file.replace(/\.[a-z]+$/i, "");
}

/**
 * Last-resort source for artists whose works lack Wikidata image claims
 * (mostly post-1929 art): freely-licensed photos of their works that
 * Commons curates in per-artist categories.
 */
async function commonsCategoryWorks(artistName: string): Promise<WorkRow[]> {
  const candidates = [
    `Paintings by ${artistName}`,
    `Works by ${artistName}`,
    `Sculptures by ${artistName}`,
    `${artistName}`,
  ];
  for (const cat of candidates) {
    try {
      const url =
        `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*` +
        `&list=categorymembers&cmtype=file&cmlimit=40` +
        `&cmtitle=${encodeURIComponent("Category:" + cat)}`;
      const json = await fetchJson(url);
      await sleep(250);
      const files: string[] = (json.query?.categorymembers ?? [])
        .map((m: any) => String(m.title).replace(/^File:/, ""))
        .filter((f: string) => /\.(jpe?g|png|tiff?)$/i.test(f));
      if (files.length >= MIN_PAINTINGS_KEEP) {
        return files.map((f) => ({
          qid: `file:${f}`,
          title: titleFromFileName(f, artistName),
          imageFile: f,
          year: null,
          articleTitle: null,
        }));
      }
    } catch {
      // try next category
    }
  }
  return [];
}

async function fetchWorks(artistQid: string, classQid: string): Promise<WorkRow[]> {
  const rows = await sparql(`
    SELECT DISTINCT ?work ?workLabel ?image ?inception ?article WHERE {
      ?work wdt:P170 wd:${artistQid} .
      ?work wdt:P18 ?image .
      ?work wdt:P31/wdt:P279* wd:${classQid} .
      OPTIONAL { ?work wdt:P571 ?inception }
      OPTIONAL { ?article schema:about ?work ; schema:isPartOf <https://en.wikipedia.org/> }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    } LIMIT 80`);
  const seen = new Set<string>();
  const works: WorkRow[] = [];
  for (const r of rows) {
    const qid = qidFromUri(r.work.value);
    if (seen.has(qid)) continue;
    seen.add(qid);
    const label: string = r.workLabel?.value ?? "";
    if (!label || /^Q\d+$/.test(label)) continue;
    works.push({
      qid,
      title: label,
      imageFile: fileNameFromImageUri(r.image.value),
      year: r.inception ? r.inception.value.slice(0, 4) : null,
      articleTitle: r.article
        ? decodeURIComponent(r.article.value.split("/wiki/").pop()!).replace(/_/g, " ")
        : null,
    });
  }
  return works;
}

async function seedArtist(periodId: number, title: string, periodEnd: number) {
  const summary = await wikiSummary(title);
  if (!summary?.extract || !summary.wikibase_item) {
    console.warn(`  !! no Wikipedia summary for ${title}, skipping`);
    return null;
  }
  const qid: string = summary.wikibase_item;

  const meta = await sparql(`
    SELECT ?birth ?death WHERE {
      OPTIONAL { wd:${qid} wdt:P569 ?birth }
      OPTIONAL { wd:${qid} wdt:P570 ?death }
    } LIMIT 1`);
  const birthYear = meta[0]?.birth ? parseInt(meta[0].birth.value.slice(0, 4)) : null;
  const deathYear = meta[0]?.death ? parseInt(meta[0].death.value.slice(0, 4)) : null;

  const notableRows = await sparql(`SELECT ?work WHERE { wd:${qid} wdt:P800 ?work . }`);
  const notable = new Set(notableRows.map((r) => qidFromUri(r.work.value)));

  // Q3305213 = painting; fall back to Q4502142 = visual artwork for non-painters
  let works = await fetchWorks(qid, "Q3305213");
  if (works.length < TARGET_PAINTINGS) {
    const extra = await fetchWorks(qid, "Q4502142");
    const have = new Set(works.map((w) => w.qid));
    works = [...works, ...extra.filter((w) => !have.has(w.qid))];
  }
  if (works.length < TARGET_PAINTINGS) {
    const fromCategory = await commonsCategoryWorks(summary.title ?? title);
    const haveFiles = new Set(works.map((w) => w.imageFile));
    works = [...works, ...fromCategory.filter((w) => !haveFiles.has(w.imageFile))];
  }
  if (works.length < MIN_PAINTINGS_KEEP) {
    console.warn(`  !! only ${works.length} works with free images for ${title}, skipping`);
    return null;
  }

  // famous = listed as notable work OR has its own English Wikipedia article
  const ranked = works
    .map((w) => ({ ...w, famous: notable.has(w.qid) || !!w.articleTitle }))
    .sort((a, b) => Number(b.famous) - Number(a.famous))
    .slice(0, MAX_PAINTINGS);

  const imgInfo = await commonsImageInfo(ranked.map((w) => w.imageFile));

  const sentences = splitSentences(summary.extract);
  const bio = sentences.slice(0, 2).join(" ");
  const whyTheyMattered = sentences.slice(2, 6).join(" ") || bio;

  const activeFrom = birthYear ? birthYear + 18 : periodEnd - 40;
  const activeTo = deathYear ?? Math.min(periodEnd, 2026);

  const [artistRow] = await db
    .insert(artists)
    .values({
      slug: slugify(title),
      periodId,
      name: summary.title ?? title,
      birthYear,
      deathYear,
      activeFrom,
      activeTo,
      portraitUrl: summary.thumbnail?.source ?? null,
      bio,
      whyTheyMattered,
      wikipediaUrl: summary.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    })
    .onConflictDoUpdate({
      target: artists.slug,
      set: { periodId, birthYear, deathYear, activeFrom, activeTo, bio, whyTheyMattered },
    })
    .returning();

  let inserted = 0;
  const seenTitles = new Set<string>();
  for (const w of ranked) {
    const img = imgInfo.get(w.imageFile);
    if (!img) continue;
    if (seenTitles.has(w.title)) {
      w.title = w.year ? `${w.title} (${w.year})` : `${w.title} (II)`;
      if (seenTitles.has(w.title)) continue;
    }
    seenTitles.add(w.title);

    let story: string | null = null;
    let funFact: string | null = null;
    if (w.articleTitle) {
      const ps = await wikiSummary(w.articleTitle);
      if (ps?.extract) {
        const ss = splitSentences(ps.extract);
        story = ss.slice(0, 4).join(" ");
        funFact = ss.slice(4, 6).join(" ") || null;
      }
      await sleep(120);
    }

    await db
      .insert(paintings)
      .values({
        artistId: artistRow.id,
        title: w.title,
        year: w.year,
        imageThumbUrl: img.thumb,
        imageMediumUrl: img.medium,
        imageLargeUrl: img.large,
        story,
        funFact,
        isFamous: w.famous,
        commonsUrl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(w.imageFile.replace(/ /g, "_"))}`,
        widthPx: img.width,
        heightPx: img.height,
      })
      .onConflictDoUpdate({
        target: [paintings.artistId, paintings.title],
        set: {
          year: w.year,
          imageThumbUrl: img.thumb,
          imageMediumUrl: img.medium,
          imageLargeUrl: img.large,
          story,
          funFact,
          isFamous: w.famous,
          widthPx: img.width,
          heightPx: img.height,
        },
      });
    inserted++;
  }
  console.log(`  ✓ ${title}: ${inserted} paintings (${ranked.filter((w) => w.famous).length} famous)`);
  return { inserted };
}

async function main() {
  console.log("Seeding art history museum…");
  for (const spec of PERIOD_SPECS) {
    const ps = await wikiSummary(spec.wikiTitle);
    const description = ps?.extract
      ? splitSentences(ps.extract).slice(0, 3).join(" ")
      : spec.name;

    const [periodRow] = await db
      .insert(periods)
      .values({
        slug: spec.slug,
        name: spec.name,
        startYear: spec.startYear,
        endYear: spec.endYear,
        description,
        accentColor: spec.accentColor,
      })
      .onConflictDoUpdate({
        target: periods.slug,
        set: {
          name: spec.name,
          startYear: spec.startYear,
          endYear: spec.endYear,
          description,
          accentColor: spec.accentColor,
        },
      })
      .returning();

    console.log(`\n${spec.name} (${spec.startYear}–${spec.endYear})`);
    let kept = 0;
    for (const artistTitle of spec.artistTitles) {
      try {
        const res = await seedArtist(periodRow.id, artistTitle, spec.endYear);
        if (res) kept++;
      } catch (e) {
        console.warn(`  !! error seeding ${artistTitle}: ${(e as Error).message}`);
      }
      await sleep(250);
    }
    if (kept < 3) console.warn(`  !! period ${spec.name} has only ${kept} artists`);
  }
  console.log("\nDone.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
