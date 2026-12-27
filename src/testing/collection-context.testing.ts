import { CollectionContext } from '../app/core/api/collection-context';
import type { CategoryOut, CollectionOut, StatusOut } from '../app/api';
import { WATER_POLO } from './water-polo-terrain.testing';

export const WP_COLLECTION: CollectionOut = {
  slug: 'wp',
  code_prefix: 'WP',
  languages: ['fr', 'nl', 'en'],
  max_level: 3,
  code_digits: 3,
  last_number: 86,
  image_guidelines: '',
  image_avoid: '',
  play_access: 'public',
  marker_elements: [],
  marker_levels: [],
  marker_shapes: [],
  preset: 'water-polo',
  ai_texts: [],
  terrain: WATER_POLO,
  image_plan_url: null,
  name: { fr: 'Règlement WP' },
  description: {},
  role: 'moderator',
  pending_transfer: null,
};

export const WP_STATUSES: StatusOut[] = [
  { key: 'draft', name: { fr: 'Brouillon' }, color: '#64748B', sort_order: 10, is_initial: true, allows_active: false },
  { key: 'to_validate', name: { fr: 'À valider' }, color: '#D97706', sort_order: 20, is_initial: false, allows_active: false },
  { key: 'validated', name: { fr: 'Validé' }, color: '#059669', sort_order: 30, is_initial: false, allows_active: true },
];

export const WP_CATEGORIES: CategoryOut[] = [{ id: 7, sort_order: 0, name: { fr: 'Exclusions' } }];

/** A CollectionContext already loaded with the WP fixtures (no HTTP). */
export function loadedContext(role: 'owner' | 'moderator' = 'moderator') {
  return {
    provide: CollectionContext,
    useFactory: () => {
      const ctx = new CollectionContext();
      ctx.collection.set({ ...WP_COLLECTION, role });
      ctx.statuses.set(WP_STATUSES);
      ctx.categories.set(WP_CATEGORIES);
      return ctx;
    },
  };
}
