"use client";

import { createContext, useContext } from "react";
import {
  deleteWatch,
  getListItem,
  logWatches,
  toggleWatchlist,
  updateLatestWatch,
  updateWatch,
} from "@/app/actions";
import type { ListItem } from "@/lib/types";

/** Everything the dialogs can read or change. The demo swaps in its own. */
export interface TrackerApi {
  logWatches(input: {
    titleId: number;
    watchedAt: string;
    entries: { seasonNumber: number | null; rating: number; isRewatch: boolean }[];
  }): Promise<void>;
  updateLatestWatch(input: {
    titleId: number;
    rating: number;
    seasonNumber?: number | null;
  }): Promise<void>;
  updateWatch(input: { watchId: number; rating: number; watchedAt: string }): Promise<void>;
  deleteWatch(watchId: number): Promise<void>;
  toggleWatchlist(titleId: number): Promise<void>;
  getListItem(titleId: number): Promise<ListItem>;
  loadProviders(titleId: number): Promise<{ name: string; logoPath: string }[]>;
  loadSeasons(titleId: number): Promise<number | null>;
}

const serverApi: TrackerApi = {
  logWatches,
  updateLatestWatch,
  updateWatch,
  deleteWatch,
  toggleWatchlist,
  getListItem,
  async loadProviders(titleId) {
    const res = await fetch(`/api/titles/${titleId}/providers`);
    return (await res.json()).providers ?? [];
  },
  async loadSeasons(titleId) {
    const res = await fetch(`/api/titles/${titleId}/seasons`);
    const { seasonCount } = await res.json();
    return typeof seasonCount === "number" ? seasonCount : null;
  },
};

const TrackerContext = createContext<TrackerApi>(serverApi);
export const TrackerProvider = TrackerContext.Provider;
export const useTracker = () => useContext(TrackerContext);
