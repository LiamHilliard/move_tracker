import assert from "node:assert/strict";
import { test } from "node:test";
import * as demo from "./demo";
import { genreAffinity } from "./taste";

const titles: demo.DemoTitle[] = Array.from({ length: 60 }, (_, i) => ({
  titleId: 100 + i,
  mediaType: i < 50 ? "movie" : "tv",
  name: `T${i}`,
  year: 2000,
  posterPath: null,
  genres: [i % 2 ? "Drama" : "Action"],
  seasonCount: i < 50 ? null : 3,
  rank: i < 50 ? i + 1 : i - 49,
}));
const empty: demo.DemoState = { watches: [], watchlist: [] };
const log = (s: demo.DemoState, titleId: number, rating: number, watchedAt = "2026-12", seasonNumber: number | null = null) =>
  demo.addWatches(s, { titleId, watchedAt, entries: [{ seasonNumber, rating, isRewatch: false }] });

test("months count back across a year", () => {
  assert.equal(demo.monthsBefore("2026-01", 2), "2025-11");
  assert.equal(demo.monthsBefore("2026-12", 0), "2026-12");
  assert.equal(demo.monthsBefore("2026-12", 12), "2025-12");
});

test("the starting data is valid and covers movies, a show and a watchlist", () => {
  const s = demo.seedState(titles, "2026-12");
  assert.deepEqual(demo.parseState(JSON.stringify(s)), s);
  assert.equal(s.watches.length, 10);
  assert.equal(s.watches.filter((w) => w.seasonNumber != null).length, 2);
  assert.equal(new Set(s.watches.map((w) => w.id)).size, 10);
  assert.ok(s.watchlist.every((id) => !s.watches.some((w) => w.titleId === id)));
});

test("the starting data survives an empty or short list", () => {
  assert.deepEqual(demo.seedState([], "2026-12"), empty);
  assert.equal(demo.seedState(titles.slice(0, 5), "2026-12").watches.length, 1);
});

test("logging marks a title watched and takes it off the watchlist", () => {
  const s = log(demo.flipWatchlist(empty, 100), 100, 4.5);
  const item = demo.toListItem(titles[0], s);
  assert.equal(item.onWatchlist, false);
  assert.equal(item.displayRating, 4.5);
  assert.deepEqual(item.scopes, [{ season: null, rating: 4.5, count: 1 }]);
});

test("fixing a rating changes the newest watch of that season only", () => {
  let s = log(log(log(empty, 150, 3, "2026-05", 1), 150, 4, "2026-06", 2), 150, 5, "2026-07", 1);
  s = demo.rerateLatest(s, { titleId: 150, rating: 2, seasonNumber: 1 });
  assert.deepEqual(s.watches.map((w) => w.rating), [3, 4, 2]);
});

test("deleting the only watch makes a title unwatched", () => {
  const s = log(empty, 100, 4);
  assert.deepEqual(demo.toListItem(titles[0], demo.removeWatch(s, s.watches[0].id)).scopes, []);
});

test("history is newest first", () => {
  const s = log(log(empty, 100, 4, "2026-12"), 101, 4, "2026-02");
  assert.deepEqual(demo.historyOrder(s).map((w) => w.titleId), [100, 101]);
});

test("suggestions follow taste and skip watched and queued titles", () => {
  let s = log(log(empty, 101, 5), 100, 1); // loves Drama, dislikes Action
  s = demo.flipWatchlist(s, 103);
  const picks = demo.suggest(titles, s, 5);
  assert.ok(picks.every((t) => t.genres[0] === "Drama"));
  assert.ok(!picks.some((t) => t.titleId === 101 || t.titleId === 103));
});

test("broken saved data is thrown away", () => {
  for (const raw of [null, "", "{", "[]", "null", '{"watches":[{}],"watchlist":[]}', '{"watches":[],"watchlist":["x"]}']) {
    assert.equal(demo.parseState(raw), null);
  }
});

test("genres with no ratings score as the average", () => {
  const score = genreAffinity([{ rating: 5, genres: ["A"] }, { rating: 3, genres: ["B"] }]);
  assert.equal(score(["A"]), 5);
  assert.equal(score(["C"]), 4);
  assert.equal(score(["A", "C"]), 4.5);
  assert.equal(score([]), 4);
});
