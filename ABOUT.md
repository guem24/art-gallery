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
| `npm run db:prune` | List paintings whose image was deleted or renamed on Commons. Add `-- --apply` to back up, remove and repair them. |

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
**Drizzle ORM**.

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
- `getArtistSlugs()` - which galleries to build ahead, and the "Surprise me" door.

### The weekly rotation trick (`src/lib/rotation.ts`)

An artist may have up to 24 paintings, but a gallery only shows ~8. Rather than
pick randomly on every load, `selectWeeklyPaintings()` **always shows the
famous works** and then deterministically rotates the rest based on a hash of
the **ISO week number + artist id**. So the gallery's "lesser-known wall"
changes once a week and is the same for every visitor that week — giving people
a reason to come back without any per-user state.

### The pages (`src/app/`)

- **`/` (`Landing.tsx`)** - a view into one of the galleries with two ways in:
  "Choose an epoch" and "Surprise me". Renders even if the DB is empty.
- **`/timeline` (`Timeline.tsx`)** - an enfilade: one slice per epoch, each
  showing its real gallery. Opening one reveals its artists; the ruler below
  shows every epoch and the chosen artist's life to scale. Works with click,
  wheel, arrow keys and swipe. `?at=<artist>` reopens where you left.
- **`/museum/[slug]` (`Museum.tsx`)** - the walkable gallery: free walk or guided
  tour, three lighting moods, a close-up view of every painting, and doors to the
  previous artist, the next artist and the timeline.
- **`/credits`** - attribution for the CC BY / CC BY-SA models.

### How a gallery is built (`src/components/museum/`)

- **`epochs/`** - one file per epoch describing its building: materials, sky,
  light, frames, architecture and furniture. Start here to change a room.
- **`engine/`** - shared by all epochs. `layout.ts` hangs the paintings and sizes
  the room, `kit.ts` and `parts.ts` build architecture, `Shell.tsx` and
  `Light.tsx` render it, `Visitor.tsx` handles walking and looking, and
  `shading.ts` adds corner shading, contact shadows and light halos. There is no
  post-processing: it took two thirds of each frame. `Quality.tsx` lowers the
  resolution on machines that cannot hold 60 fps.
- Units are metres, the floor is y = 0, visitors enter at +z facing -z.
- `?debug` on a gallery URL shows world coordinates for placing props.
- `node scripts/fetch-assets.mjs` downloads and compresses the CC0 textures, skies
  and models from Poly Haven into `public/`.
- Loading order: the artist's page shows at once over a blurred still. Walls and
  floor load first, shaders are built in the background (`compile.ts`), then come
  furniture, small painting previews and finally the full-size paintings, nearest
  first (`src/lib/imageQueue.ts`). The timeline fetches the open epoch's walls in
  advance (`warm.ts`).
- A file that fails to load is left out (`Fallback.tsx`). Without WebGL the visitor
  gets the paintings as a plain page (`FlatGallery.tsx`).
- `public/epochs/<period>.webp` are screenshots of the rooms, used by the timeline
  and the landing page. Retake them after changing a room, and scale a copy to
  640 px wide into `public/epochs/small/`.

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
│  │  ├─ timeline/Timeline.tsx        # epoch timeline (client)
│  │  └─ museum/
│  │     ├─ Museum.tsx                 # the Three.js gallery (client)
│  │     ├─ Inspect.tsx                # close-up view of a painting
│  │     ├─ engine/                    # layout, materials, light, movement
│  │     └─ epochs/                    # one building per epoch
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
