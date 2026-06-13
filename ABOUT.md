# The Infinite Museum

An interactive, 3D-walkable museum of art history. You enter through a landing
hall, browse a timeline of art movements from Gothic to contemporary, and step
into a first-person 3D gallery for any artist where their paintings hang on the
walls — rendered in WebGL, complete with reflective floors, framed canvases,
and wall text you can walk up to and read.

All of the content (periods, artists, paintings, biographies, image files) is
sourced **exclusively from Wikipedia, Wikidata, and Wikimedia Commons**, so the
project ships with no proprietary data — it builds its own dataset by crawling
those public APIs.

---

## Quick start

> You only need to do step 3 (the seed) once. After that, `npm run dev` is all
> you need day to day.

```bash
# 1. Install dependencies (already present in node_modules, but to be safe)
npm install

# 2. Make sure the database connection string is set.
#    A .env.local already exists pointing at a Neon Postgres instance.
#    If you need your own, copy the example and fill it in:
cp .env.example .env.local      # then edit DATABASE_URL

# 3. Create the database tables, then fill them with art-history data.
npm run db:push                 # creates the periods/artists/paintings tables
npm run db:seed                 # crawls Wikipedia/Wikidata/Commons (~10–20 min)

# 4. Start the dev server
npm run dev
```

Then open **http://localhost:3000**.

> ⚠️ The seed step makes thousands of polite, rate-limited requests to the
> Wikimedia APIs and takes roughly **10–20 minutes**. It is re-runnable and
> idempotent (every write is an upsert), so you can stop and restart it safely.
> The landing page renders even before the database is seeded — the rest of the
> app needs the data.

---

## How to run it (all commands)

| Command | What it does |
|---|---|
| `npm run dev` | Start Next.js in development mode at `localhost:3000` (hot reload). |
| `npm run build` | Production build. |
| `npm run start` | Run the production build (run `npm run build` first). |
| `npm run db:push` | Push the Drizzle schema to Postgres — creates/updates tables. |
| `npm run db:seed` | Crawl Wikimedia and populate the database. Idempotent. |

### Prerequisites

- **Node.js** (v20.14.0 is what this project was last run with).
- A **PostgreSQL** database. The project is wired for **Neon** (serverless
  Postgres over HTTP), and `.env.local` already contains a working
  `DATABASE_URL`. Any Postgres reachable from that driver works.

The only environment variable is:

```
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
```

---

## What was built — the architecture

This is a **Next.js 15 (App Router) + React 19** application written in
TypeScript. The 3D galleries run on **Three.js** via **react-three-fiber** and
**@react-three/drei**. Data lives in **Postgres**, accessed through the
**Drizzle ORM**. Animations use **GSAP**.

```
Browser ──▶ Next.js App Router (server components)
                 │
                 ├─ src/db/queries.ts  ──▶  Drizzle ORM  ──▶  Neon Postgres
                 │
                 └─ Client components (Three.js / react-three-fiber) render the 3D scenes

scripts/seed.ts  ──▶  Wikipedia REST + Wikidata SPARQL + Commons API  ──▶  Postgres
```

### The data model (`src/db/schema.ts`)

Three tables, defined with Drizzle:

- **`periods`** — art movements (Renaissance, Baroque, Impressionism, …).
  Each has a slug, name, start/end years, a description, and an `accentColor`
  used to theme the UI.
- **`artists`** — one row per artist, linked to a period. Holds slug, name,
  birth/death years, active range, a portrait URL, a `bio`, a
  `whyTheyMattered` blurb, and a Wikipedia link.
- **`paintings`** — works belonging to an artist. Three image URLs (thumb /
  medium / large, all direct `upload.wikimedia.org` links), a `story`, a
  `funFact`, an `isFamous` flag, pixel dimensions (used to compute aspect ratio
  when hanging the canvas), and a Commons source URL.

Foreign keys connect `paintings → artists → periods`. Unique indexes on slugs
and on `(artistId, title)` are what make the seed idempotent — re-running it
upserts instead of duplicating.

### Where the data comes from (`scripts/seed.ts`)

The seed is the most substantial piece of the build. For a hard-coded list of
14 periods and their canonical artists it:

1. Fetches each period's and artist's summary from the **Wikipedia REST API**
   (bio text, portrait thumbnail, Wikidata QID).
2. Queries **Wikidata via SPARQL** for each artist's birth/death dates, their
   notable works (`P800`), and all of their paintings (`P170` creator +
   `P18` image), falling back to "visual artwork" for non-painters and then to
   **Commons category listings** for modern artists whose works lack Wikidata
   image claims.
3. Resolves each image file through the **Commons `imageinfo` API** to get
   direct CDN URLs at three sizes plus real pixel dimensions.
4. Ranks paintings (notable / has-own-article = "famous"), pulls per-painting
   story text from each work's own Wikipedia article, and upserts everything.

It is deliberately polite: a custom User-Agent, `sleep()` between calls, and
exponential backoff on HTTP 429/5xx.

### Server data access (`src/db/queries.ts`)

A thin query layer the pages call directly:

- `getPeriodsWithArtists()` — everything the timeline needs, in two queries.
- `getArtistBySlug(slug)` — artist + their period (joined).
- `getWeeklyPaintingsForArtist(id)` — see rotation below.
- `getRandomArtistSlug()` — powers the "Surprise Me!" door.

### The weekly rotation trick (`src/lib/rotation.ts`)

An artist may have up to 24 paintings, but a gallery only shows ~8. Rather than
pick randomly on every load, `selectWeeklyPaintings()` **always shows the
famous works** and then deterministically rotates the rest based on a hash of
the **ISO week number + artist id**. So the gallery's "lesser-known wall"
changes once a week and is the same for every visitor that week — giving people
a reason to come back without any per-user state.

### The pages (`src/app/`)

- **`/` (`page.tsx` → `Landing.tsx`)** — a stylized entry hall with doors:
  "Walk the Timeline" and "Surprise Me!" (jumps to a random artist's gallery).
  Server-rendered, `force-dynamic` so the random pick changes; renders even if
  the DB is empty.
- **`/timeline` (`Timeline.tsx`)** — the scrollable, animated timeline of all
  periods and their artists. Cached for an hour (`revalidate = 3600`).
- **`/museum/[slug]` (`Museum.tsx`)** — the headline feature: a **first-person
  3D gallery**. It lays out the artist's weekly paintings on four walls
  (`layoutRoom`), hangs each as a correctly-proportioned framed canvas, adds a
  reflective floor, ceiling, lighting, and readable wall text, and lets you
  walk around with pointer-lock controls. Textures are loaded through
  `useSafeTexture.ts`, a custom hook that fetches each image and uploads it to
  WebGL via a 2D canvas to dodge cross-origin texture bugs.

### The API routes (`src/app/api/`)

JSON mirrors of the query layer, handy for debugging or external use:

- `GET /api/periods` — all periods with artists.
- `GET /api/artists/[slug]` — one artist + period.
- `GET /api/artists/[slug]/paintings` — that artist's current weekly paintings.

---

## Tech stack summary

| Concern | Choice |
|---|---|
| Framework | Next.js 15 (App Router), React 19 |
| Language | TypeScript |
| 3D / WebGL | Three.js, @react-three/fiber, @react-three/drei |
| Animation | GSAP |
| Database | PostgreSQL (Neon serverless driver) |
| ORM / migrations | Drizzle ORM + drizzle-kit |
| Data source | Wikipedia REST, Wikidata SPARQL, Wikimedia Commons |
| Seed runtime | tsx |

---

## Project layout

```
art gallery/
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                     # landing (/)
│  │  ├─ layout.tsx                   # root layout, fonts, metadata
│  │  ├─ not-found.tsx
│  │  ├─ timeline/page.tsx            # /timeline
│  │  ├─ museum/[slug]/page.tsx       # /museum/:slug  (the 3D gallery)
│  │  └─ api/
│  │     ├─ periods/route.ts
│  │     └─ artists/[slug]/route.ts
│  │     └─ artists/[slug]/paintings/route.ts
│  ├─ components/
│  │  ├─ landing/Landing.tsx          # entry hall (client)
│  │  ├─ timeline/Timeline.tsx        # animated timeline (client)
│  │  └─ museum/Museum.tsx            # the Three.js gallery (client)
│  ├─ db/
│  │  ├─ schema.ts                    # Drizzle table definitions
│  │  ├─ index.ts                     # db client (Neon + Drizzle)
│  │  └─ queries.ts                   # server-side query functions
│  └─ lib/
│     ├─ rotation.ts                  # weekly painting selection
│     └─ useSafeTexture.ts            # safe WebGL texture loading
├─ scripts/seed.ts                    # Wikimedia crawler / DB seeder
├─ drizzle.config.ts                  # points drizzle-kit at the schema + DB
├─ next.config.ts                     # allows Wikimedia image hosts
├─ .env.local                         # DATABASE_URL (gitignored normally)
└─ package.json
```

---

## Troubleshooting

- **Pages error / are empty but landing works** → the database isn't seeded.
  Run `npm run db:push` then `npm run db:seed`.
- **Images don't appear in the 3D gallery** → check the browser console; the
  app falls back to a classic loader, but a blocked Wikimedia host or offline
  network will leave canvases blank. `next.config.ts` must list the Wikimedia
  hostnames (it does).
- **`DATABASE_URL` undefined** → ensure `.env.local` exists and contains it.
  `drizzle.config.ts` and `scripts/seed.ts` both load `.env.local` explicitly.
- **Seed is slow / shows 429 warnings** → expected; it backs off and retries.
  Let it run.
```
