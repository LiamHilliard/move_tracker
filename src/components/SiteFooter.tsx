export function SiteFooter() {
  return (
    <footer className="border-t border-zinc-800 px-4 py-6 text-sm text-zinc-400 sm:px-6">
      <div className="mx-auto w-full max-w-5xl space-y-2">
        <p>
          Made by{" "}
          <a href="https://liamhilliard.com" className="text-amber-400 hover:underline">
            Liam Hilliard
          </a>
        </p>
        <p className="text-xs text-zinc-500">
          This website uses{" "}
          <a href="https://www.themoviedb.org" className="hover:underline">
            TMDB
          </a>{" "}
          and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.
          Streaming data is from{" "}
          <a href="https://www.justwatch.com" className="hover:underline">
            JustWatch
          </a>
          .
        </p>
      </div>
    </footer>
  );
}
