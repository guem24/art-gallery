import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const periods = pgTable(
  "periods",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    startYear: integer("start_year").notNull(),
    endYear: integer("end_year").notNull(),
    description: text("description").notNull(),
    accentColor: text("accent_color").notNull(),
  },
  (t) => [uniqueIndex("periods_slug_idx").on(t.slug)]
);

export const artists = pgTable(
  "artists",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    periodId: integer("period_id")
      .notNull()
      .references(() => periods.id),
    name: text("name").notNull(),
    birthYear: integer("birth_year"),
    deathYear: integer("death_year"),
    activeFrom: integer("active_from").notNull(),
    activeTo: integer("active_to").notNull(),
    portraitUrl: text("portrait_url"),
    bio: text("bio").notNull(),
    whyTheyMattered: text("why_they_mattered").notNull(),
    wikipediaUrl: text("wikipedia_url").notNull(),
  },
  (t) => [uniqueIndex("artists_slug_idx").on(t.slug)]
);

export const paintings = pgTable(
  "paintings",
  {
    id: serial("id").primaryKey(),
    artistId: integer("artist_id")
      .notNull()
      .references(() => artists.id),
    title: text("title").notNull(),
    year: text("year"),
    imageThumbUrl: text("image_thumb_url").notNull(),
    imageMediumUrl: text("image_medium_url").notNull(),
    imageLargeUrl: text("image_large_url").notNull(),
    story: text("story"),
    funFact: text("fun_fact"),
    isFamous: boolean("is_famous").notNull().default(false),
    commonsUrl: text("commons_url"),
    widthPx: integer("width_px"),
    heightPx: integer("height_px"),
  },
  (t) => [uniqueIndex("paintings_artist_title_idx").on(t.artistId, t.title)]
);
