"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import * as demo from "@/lib/demo";
import type { ListItem } from "@/lib/types";
import { HistoryList } from "./HistoryList";
import { TopLists } from "./TopLists";
import { TrackerProvider, type TrackerApi } from "./TrackerApi";
import { WatchlistGrid } from "./WatchlistGrid";

const KEY = "watch-tracker-demo";
const SUGGESTION_COUNT = 15;
const TABS = ["Top Lists", "Suggestions", "Watchlist", "History"] as const;

// Saved in this browser only. `memory` keeps the demo working when storage is blocked.
let memory: string | null = null;
const listeners = new Set<() => void>();

function readSaved(): string | null {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function writeSaved(raw: string | null) {
  memory = raw;
  try {
    if (raw == null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, raw);
  } catch {
    // Storage blocked or full: memory still has it.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function DemoApp({ titles, month }: { titles: demo.DemoTitle[]; month: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Top Lists");
  const raw = useSyncExternalStore(subscribe, readSaved, () => null);
  const seed = useMemo(() => demo.seedState(titles, month), [titles, month]);
  const state = useMemo(() => demo.parseState(raw) ?? seed, [raw, seed]);

  const api = useMemo<TrackerApi>(() => {
    const current = () => demo.parseState(readSaved()) ?? seed;
    const save = async (next: demo.DemoState) => writeSaved(JSON.stringify(next));
    return {
      logWatches: (input) => save(demo.addWatches(current(), input)),
      updateLatestWatch: (input) => save(demo.rerateLatest(current(), input)),
      updateWatch: ({ watchId, ...change }) => save(demo.editWatch(current(), watchId, change)),
      deleteWatch: (id) => save(demo.removeWatch(current(), id)),
      toggleWatchlist: (id) => save(demo.flipWatchlist(current(), id)),
      async getListItem(id) {
        const title = titles.find((t) => t.titleId === id);
        if (!title) throw new Error(`Unknown title: ${id}`);
        return demo.toListItem(title, current());
      },
      loadProviders: async () => [],
      loadSeasons: async (id) => titles.find((t) => t.titleId === id)?.seasonCount ?? null,
    };
  }, [titles, seed]);

  const items = titles.map((t) => demo.toListItem(t, state));
  const unranked = (list: ListItem[]) => list.map((i) => ({ ...i, rank: undefined }));
  const byId = new Map(titles.map((t) => [t.titleId, t]));
  const history = demo.historyOrder(state).flatMap(({ id, ...w }) => {
    const t = byId.get(w.titleId);
    return t
      ? [{ watchId: id, name: t.name, posterPath: t.posterPath, mediaType: t.mediaType, ...w }]
      : [];
  });

  return (
    <TrackerProvider value={api}>
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <header className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Demo</h1>
          <p className="mt-1 max-w-prose text-sm text-zinc-400">
            These ratings are made up. Tap a poster to rate it, and the suggestions change with
            you. It only saves in your browser.{" "}
            <button
              type="button"
              onClick={() => writeSaved(null)}
              className="text-amber-400 hover:underline"
            >
              Start over
            </button>
          </p>
        </header>

        <div className="mb-6 grid grid-cols-2 gap-1.5 sm:flex">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-lg border px-4 py-2 text-sm font-medium ${
                tab === t
                  ? "border-amber-500 text-amber-300"
                  : "border-zinc-800 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === "Top Lists" && (
          <TopLists
            movies={items.filter((i) => i.mediaType === "movie")}
            shows={items.filter((i) => i.mediaType === "tv")}
            canLog
            canSearch={false}
          />
        )}
        {tab === "Suggestions" && (
          <>
            <p className="mb-4 text-sm text-zinc-400">
              Top-list titles not watched yet, closest to the ratings first.
            </p>
            <WatchlistGrid
              items={unranked(
                demo
                  .suggest(titles, state, SUGGESTION_COUNT)
                  .map((t) => demo.toListItem(t, state)),
              )}
            />
          </>
        )}
        {tab === "Watchlist" &&
          (state.watchlist.length > 0 ? (
            <WatchlistGrid items={unranked(items.filter((i) => i.onWatchlist))} />
          ) : (
            <p className="text-sm text-zinc-400">Nothing queued. Add something from Top Lists.</p>
          ))}
        {tab === "History" &&
          (history.length > 0 ? (
            <div className="max-w-2xl">
              <HistoryList entries={history} />
            </div>
          ) : (
            <p className="text-sm text-zinc-400">Nothing logged yet. Rate something first.</p>
          ))}
      </main>
    </TrackerProvider>
  );
}
