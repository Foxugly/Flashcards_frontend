import { ParamMap, Params } from '@angular/router';

import { CardsListRequestParams, IllustrationEnum } from '../../api';

/** A category id, or `'none'` for the cards without a category. */
export type CategoryFilter = number | 'none';

/**
 * Card list filters; they live in the URL so a filtered list can be shared.
 * Every criterion is a multi-select: empty = no filter, several values = any of them.
 */
export interface CardFilters {
  statuses: string[];
  categories: CategoryFilter[];
  levels: number[];
  active: boolean[];
  /** Languages: cards missing a title in any of them. */
  missing: string[];
  image: boolean[];
  /** Latest reference check: ok, doubt, error or none (never checked). */
  checks: string[];
  /** Where the illustration stands: todo, review (an image to choose), done. */
  illustrations: IllustrationEnum[];
  /** A player's report is waiting. */
  reported: boolean;
  archived: boolean;
  q: string;
  page: number;
}

export const ILLUSTRATIONS: readonly IllustrationEnum[] = [IllustrationEnum.Todo, IllustrationEnum.Review, IllustrationEnum.Done];

const INT = /^\d+$/;
const int = (v: string | null): number | null => (v !== null && INT.test(v) ? Number(v) : null);
const bools = (vs: string[]): boolean[] => {
  const out: boolean[] = [];
  for (const v of vs) {
    const b = v === 'true' ? true : v === 'false' ? false : null;
    if (b !== null && !out.includes(b)) out.push(b);
  }
  return out;
};
const all = (q: ParamMap, name: string): string[] => q.getAll(name).filter((v) => !!v);

export function filtersFromQuery(q: ParamMap): CardFilters {
  return {
    statuses: all(q, 'status'),
    categories: all(q, 'category')
      .map((v): CategoryFilter | null => (v === 'none' ? 'none' : int(v)))
      .filter((v): v is CategoryFilter => v !== null),
    levels: all(q, 'level').map(int).filter((v): v is number => v !== null),
    active: bools(all(q, 'active')),
    missing: all(q, 'missing'),
    image: bools(all(q, 'image')),
    checks: all(q, 'check'),
    illustrations: ILLUSTRATIONS.filter((v) => q.getAll('illustration').includes(v)),
    reported: q.get('reported') === 'true',
    archived: q.get('archived') === 'true',
    q: q.get('q') ?? '',
    page: Math.max(1, int(q.get('page')) ?? 1),
  };
}

export function filtersToQuery(f: CardFilters): Params {
  const out: Params = {};
  const put = (name: string, values: unknown[]) => {
    if (values.length) out[name] = values.map(String);
  };
  put('status', f.statuses);
  put('category', f.categories);
  put('level', f.levels);
  put('active', f.active);
  put('missing', f.missing);
  put('image', f.image);
  put('check', f.checks);
  put('illustration', f.illustrations);
  if (f.reported) out['reported'] = 'true';
  if (f.archived) out['archived'] = 'true';
  if (f.q) out['q'] = f.q;
  if (f.page > 1) out['page'] = String(f.page);
  return out;
}

export function filtersToRequest(slug: string, f: CardFilters): CardsListRequestParams {
  const req: CardsListRequestParams = { slug, page: f.page };
  if (f.statuses.length) req.status = f.statuses;
  if (f.categories.length) req.category = f.categories.map(String);
  if (f.levels.length) req.level = f.levels;
  if (f.active.length) req.active = f.active;
  if (f.missing.length) req.missingLanguage = f.missing;
  if (f.image.length) req.hasImage = f.image;
  if (f.checks.length) req.check = f.checks;
  if (f.illustrations.length) req.illustration = f.illustrations;
  if (f.reported) req.reported = true;
  if (f.archived) req.archived = true;
  if (f.q) req.q = f.q;
  return req;
}
