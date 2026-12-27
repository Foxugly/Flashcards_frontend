/** What this device remembers for a player without account. */
export interface LocalGame {
  total: number;
  right: number;
  created_at: string;
}

export interface LastPlayed {
  slug: string;
  name: Record<string, string>;
}

const GAMES = 'flashcards.play.games.';
const MARKS = 'flashcards.play.marks.';
const LAST = 'flashcards.play.last';
const KEPT = 10;

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: nothing is remembered */
  }
}

export function localGames(slug: string): LocalGame[] {
  const games = read<LocalGame[]>(GAMES + slug);
  return Array.isArray(games) ? games : [];
}

export function rememberGame(slug: string, game: LocalGame): void {
  write(GAMES + slug, [game, ...localGames(slug)].slice(0, KEPT));
}

/** The codes of the questions to see again. */
export function localMarks(slug: string): string[] {
  const marks = read<string[]>(MARKS + slug);
  return Array.isArray(marks) ? marks : [];
}

export function rememberMarks(slug: string, codes: string[]): void {
  write(MARKS + slug, codes);
}

/** So that « Mes collections » shows it after signing up. */
export function lastPlayed(): LastPlayed | null {
  const last = read<LastPlayed>(LAST);
  return last?.slug && last.name ? last : null;
}

export function rememberPlayed(last: LastPlayed): void {
  write(LAST, last);
}
