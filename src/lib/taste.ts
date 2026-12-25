/**
 * Scores a title's genres by how highly the given ratings score each genre.
 * Genres with no ratings yet count as the overall average.
 */
export function genreAffinity(
  rated: { rating: number; genres: string[] }[],
): (genres: string[]) => number {
  const byGenre = new Map<string, { sum: number; n: number }>();
  let total = 0;
  for (const { rating, genres } of rated) {
    total += rating;
    for (const g of genres) {
      const s = byGenre.get(g) ?? { sum: 0, n: 0 };
      s.sum += rating;
      s.n++;
      byGenre.set(g, s);
    }
  }
  const average = rated.length > 0 ? total / rated.length : 0;
  return (genres) => {
    if (genres.length === 0) return average;
    let sum = 0;
    for (const g of genres) {
      const s = byGenre.get(g);
      sum += s ? s.sum / s.n : average;
    }
    return sum / genres.length;
  };
}
