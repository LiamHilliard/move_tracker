import { genreAffinity } from "./taste";
import type { ListItem } from "./types";

// The public demo: made-up ratings that live in the visitor's browser.
// Nothing in this file talks to the server or the database.

/** A top-list title with no one's tracking data on it. */
export type DemoTitle = Pick<
  ListItem,
  "titleId" | "mediaType" | "name" | "year" | "posterPath" | "genres" | "seasonCount"
> & { rank: number };

export interface DemoWatch {
  id: number;
  titleId: number;
  seasonNumber: number | null;
  rating: number;
  /** "YYYY-MM" */
  watchedAt: string;
  isRewatch: boolean;
}

export interface DemoState {
  watches: DemoWatch[];
  watchlist: number[];
}

/** "2026-01" minus 2 months is "2025-11". */
export function monthsBefore(month: string, n: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 - n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

// [place in the movie list, rating, months ago]
const SEED_MOVIES = [
  [2, 4.5, 0], [8, 5, 0], [11, 4, 1], [5, 3.5, 1], [15, 4.5, 2], [21, 3, 3],
  [30, 4, 5], [44, 2.5, 8],
] as const;
const SEED_WATCHLIST = [4, 17, 26, 39];

export function seedState(titles: DemoTitle[], month: string): DemoState {
  const movies = titles.filter((t) => t.mediaType === "movie");
  const show = titles.find((t) => t.mediaType === "tv" && (t.seasonCount ?? 0) >= 2);
  const drafts: Omit<DemoWatch, "id">[] = SEED_MOVIES.flatMap(([i, rating, ago]) =>
    movies[i]
      ? [{
          titleId: movies[i].titleId,
          seasonNumber: null,
          rating,
          watchedAt: monthsBefore(month, ago),
          isRewatch: false,
        }]
      : [],
  );
  if (show) {
    for (const [seasonNumber, rating, ago] of [[1, 4, 4], [2, 4.5, 2]] as const) {
      drafts.push({
        titleId: show.titleId,
        seasonNumber,
        rating,
        watchedAt: monthsBefore(month, ago),
        isRewatch: false,
      });
    }
  }
  return {
    // Oldest first, so ids go up over time like they do in the real app.
    watches: drafts
      .sort((a, b) => a.watchedAt.localeCompare(b.watchedAt))
      .map((w, i) => ({ id: i + 1, ...w })),
    watchlist: SEED_WATCHLIST.flatMap((i) => (movies[i] ? [movies[i].titleId] : [])),
  };
}

const byDate = (a: DemoWatch, b: DemoWatch) =>
  a.watchedAt.localeCompare(b.watchedAt) || a.id - b.id;

export function toListItem(title: DemoTitle, state: DemoState): ListItem {
  const mine = state.watches.filter((w) => w.titleId === title.titleId).sort(byDate);
  const scopes = new Map<number | null, { rating: number; count: number }>();
  for (const w of mine) {
    scopes.set(w.seasonNumber, {
      rating: w.rating,
      count: (scopes.get(w.seasonNumber)?.count ?? 0) + 1,
    });
  }
  return {
    ...title,
    onWatchlist: state.watchlist.includes(title.titleId),
    scopes: [...scopes].map(([season, v]) => ({ season, ...v })),
    displayRating: mine.at(-1)?.rating ?? null,
  };
}

export function addWatches(
  state: DemoState,
  input: {
    titleId: number;
    watchedAt: string;
    entries: Pick<DemoWatch, "seasonNumber" | "rating" | "isRewatch">[];
  },
): DemoState {
  const next = Math.max(0, ...state.watches.map((w) => w.id)) + 1;
  return {
    watches: [
      ...state.watches,
      ...input.entries.map((e, i) => ({
        id: next + i,
        titleId: input.titleId,
        watchedAt: input.watchedAt,
        ...e,
      })),
    ],
    // Same as the real app: logging something takes it off the watchlist.
    watchlist: state.watchlist.filter((id) => id !== input.titleId),
  };
}

export function rerateLatest(
  state: DemoState,
  input: { titleId: number; rating: number; seasonNumber?: number | null },
): DemoState {
  const latest = state.watches
    .filter(
      (w) =>
        w.titleId === input.titleId &&
        (input.seasonNumber == null || w.seasonNumber === input.seasonNumber),
    )
    .sort(byDate)
    .at(-1);
  if (!latest) return state;
  return editWatch(state, latest.id, { rating: input.rating });
}

export function editWatch(
  state: DemoState,
  id: number,
  change: Partial<Pick<DemoWatch, "rating" | "watchedAt">>,
): DemoState {
  return {
    ...state,
    watches: state.watches.map((w) => (w.id === id ? { ...w, ...change } : w)),
  };
}

export function removeWatch(state: DemoState, id: number): DemoState {
  return { ...state, watches: state.watches.filter((w) => w.id !== id) };
}

export function flipWatchlist(state: DemoState, titleId: number): DemoState {
  return {
    ...state,
    watchlist: state.watchlist.includes(titleId)
      ? state.watchlist.filter((id) => id !== titleId)
      : [...state.watchlist, titleId],
  };
}

/** Newest first, for the diary. */
export function historyOrder(state: DemoState): DemoWatch[] {
  return [...state.watches].sort((a, b) => byDate(b, a));
}

/** Unwatched titles, closest to the visitor's ratings first. */
export function suggest(titles: DemoTitle[], state: DemoState, limit: number): DemoTitle[] {
  const byId = new Map(titles.map((t) => [t.titleId, t]));
  // Only the newest rating of each movie or season counts, like the real app.
  const latest = new Map<string, DemoWatch>();
  for (const w of [...state.watches].sort(byDate)) {
    latest.set(`${w.titleId}:${w.seasonNumber}`, w);
  }
  const affinity = genreAffinity(
    [...latest.values()].map((w) => ({
      rating: w.rating,
      genres: byId.get(w.titleId)?.genres ?? [],
    })),
  );
  const seen = new Set([...state.watches.map((w) => w.titleId), ...state.watchlist]);
  return titles
    .filter((t) => !seen.has(t.titleId))
    .map((t) => ({ t, score: affinity(t.genres) }))
    .sort((a, b) => b.score - a.score || a.t.rank - b.t.rank)
    .slice(0, limit)
    .map(({ t }) => t);
}

/** Reads saved demo data. Anything malformed gives null, so the demo starts fresh. */
export function parseState(raw: string | null): DemoState | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as DemoState;
    const ok =
      Array.isArray(s.watches) &&
      Array.isArray(s.watchlist) &&
      s.watchlist.every(Number.isInteger) &&
      s.watches.every(
        (w) =>
          Number.isInteger(w.id) &&
          Number.isInteger(w.titleId) &&
          (w.seasonNumber === null || Number.isInteger(w.seasonNumber)) &&
          typeof w.rating === "number" &&
          /^\d{4}-\d{2}$/.test(w.watchedAt),
      );
    return ok ? s : null;
  } catch {
    return null;
  }
}
