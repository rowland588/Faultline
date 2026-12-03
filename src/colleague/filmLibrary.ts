/* Factory Science films. The list is the mp4s in public/factory-science,
 * refreshed by scripts/factory-films.mjs on each build. A new file pushed to
 * main is in the library after that build. */
import films from './factoryFilms.json';

export interface LibraryFilm { id: string; title: string; about: string }

export const FACTORY_SCIENCE: readonly LibraryFilm[] = films;

const skip = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'film', 'video', 'about', 'how']);

/** A Factory Science film whose title contains the words of the ask. */
export function findLibraryFilm(subject: string): LibraryFilm | undefined {
  const words = subject.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !skip.has(w));
  if (!words.length) return;
  let best: { film: LibraryFilm; score: number } | undefined;
  for (const film of FACTORY_SCIENCE) {
    const hay = `${film.title} ${film.about}`.toLowerCase();
    const score = words.filter(w => hay.includes(w)).length;
    if (score === 0) continue;
    if (score === words.length || score >= 2) {
      if (!best || score > best.score) best = { film, score };
    }
  }
  return best?.film;
}
