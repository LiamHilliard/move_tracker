import { asc, eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { DemoApp } from "@/components/DemoApp";
import { db } from "@/db";
import { titles, topListEntries } from "@/db/schema";
import type { DemoTitle } from "@/lib/demo";
import { tvDetails } from "@/lib/tmdb";

export const metadata = { title: "Demo · Watch Tracker" };
export const dynamic = "force-dynamic";

// Public page, so it only ever reads the top lists. Never add watches,
// watchlists or users here. Cached for a day so visitors don't hit the database.
const loadSeasonCount = unstable_cache(
  async (tmdbId: number) => (await tvDetails(tmdbId)).number_of_seasons,
  ["demo-season-count"],
  { revalidate: 86400 },
);

const loadTitles = unstable_cache(
  () =>
    db
      .select({
        rank: topListEntries.rank,
        titleId: titles.id,
        tmdbId: titles.tmdbId,
        mediaType: titles.mediaType,
        name: titles.name,
        year: titles.year,
        posterPath: titles.posterPath,
        genres: titles.genres,
        seasonCount: titles.seasonCount,
      })
      .from(topListEntries)
      .innerJoin(titles, eq(titles.id, topListEntries.titleId))
      .orderBy(asc(topListEntries.rank)),
  ["demo-titles"],
  { revalidate: 86400 },
);

async function loadDemoTitles(): Promise<DemoTitle[]> {
  const rows = await loadTitles();
  const loaded = await Promise.all(
    rows.map(async ({ tmdbId, genres, ...t }) => ({
      ...t,
      genres: genres ?? [],
      seasonCount:
        t.mediaType === "tv" && t.seasonCount == null
          ? // A failed lookup isn't cached, so the next visit tries again.
            await loadSeasonCount(tmdbId).catch((e: unknown) => {
              console.error("demo: season lookup failed", e instanceof Error ? e.message : e);
              return null;
            })
          : t.seasonCount,
    })),
  );
  // A show can't be rated without knowing its seasons, so leave those out.
  return loaded.filter((t) => t.mediaType === "movie" || t.seasonCount != null);
}

export default async function DemoPage() {
  const month = new Date().toISOString().slice(0, 7);
  return <DemoApp titles={await loadDemoTitles()} month={month} />;
}
