import type { Turn } from './play-result.component';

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
const CURRENT = 'flashcards.play.current.';
const KEPT = 10;
const RESUMABLE_MS = 7 * 24 * 3600 * 1000;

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

/** A game not finished yet: closing or reloading the page does not lose it. */
export interface CurrentGame {
  /** The account that plays, null for a guest. */
  user: number | null;
  game: number | null;
  drafts: boolean;
  turns: Turn[];
  index: number;
  at: number;
}

export function currentGame(slug: string, user: number | null): CurrentGame | null {
  const g = read<CurrentGame>(CURRENT + slug);
  if (!g || !Array.isArray(g.turns) || !g.turns[g.index] || g.user !== user) return null;
  return Date.now() - g.at < RESUMABLE_MS ? g : null;
}

export function rememberCurrent(slug: string, game: Omit<CurrentGame, 'at'>): void {
  write(CURRENT + slug, { ...game, at: Date.now() });
}

export function forgetCurrent(slug: string): void {
  try {
    localStorage.removeItem(CURRENT + slug);
  } catch {
    /* storage unavailable: nothing was remembered */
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
