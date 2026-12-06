import { ParamMap, Params } from '@angular/router';

import { CardsListRequestParams } from '../../api';

/** Card list filters; they live in the URL so a filtered list can be shared. */
export interface CardFilters {
  /** Checked statuses; empty = all statuses. */
  statuses: string[];
  category: number | null;
  level: number | null;
  active: boolean | null;
  missing: string | null;
  image: boolean | null;
  archived: boolean;
  q: string;
  page: number;
}

const bool = (v: string | null): boolean | null => (v === 'true' ? true : v === 'false' ? false : null);
const int = (v: string | null): number | null => (v !== null && /^\d+$/.test(v) ? Number(v) : null);

export function filtersFromQuery(q: ParamMap): CardFilters {
  return {
    statuses: q.getAll('status').filter((s) => !!s),
    category: int(q.get('category')),
    level: int(q.get('level')),
    active: bool(q.get('active')),
    missing: q.get('missing') || null,
    image: bool(q.get('image')),
    archived: q.get('archived') === 'true',
    q: q.get('q') ?? '',
    page: Math.max(1, int(q.get('page')) ?? 1),
  };
}

export function filtersToQuery(f: CardFilters): Params {
  const out: Params = {};
  if (f.statuses.length) out['status'] = f.statuses;
  if (f.category !== null) out['category'] = String(f.category);
  if (f.level !== null) out['level'] = String(f.level);
  if (f.active !== null) out['active'] = String(f.active);
  if (f.missing) out['missing'] = f.missing;
  if (f.image !== null) out['image'] = String(f.image);
  if (f.archived) out['archived'] = 'true';
  if (f.q) out['q'] = f.q;
  if (f.page > 1) out['page'] = String(f.page);
  return out;
}

export function filtersToRequest(slug: string, f: CardFilters): CardsListRequestParams {
  const req: CardsListRequestParams = { slug, page: f.page };
  if (f.statuses.length) req.status = f.statuses;
  if (f.category !== null) req.category = f.category;
  if (f.level !== null) req.level = f.level;
  if (f.active !== null) req.active = f.active;
  if (f.missing) req.missingLanguage = f.missing;
  if (f.image !== null) req.hasImage = f.image;
  if (f.archived) req.archived = true;
  if (f.q) req.q = f.q;
  return req;
}
