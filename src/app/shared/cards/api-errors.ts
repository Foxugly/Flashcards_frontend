import { HttpErrorResponse } from '@angular/common/http';

/** API error codes with their own message (Flashcards_server services). */
export const API_ERROR_CODES = [
  'transition_not_allowed',
  'status_needs_correct_answer',
  'card_not_publishable',
  'invalid_image',
  'invalid_code_digits',
  'invalid_code_prefix',
  'number_taken',
  'invalid_number',
  'invalid_reference',
  'language_not_in_collection',
  'category_not_in_collection',
  'level_out_of_range',
  'level_in_use',
  'code_taken',
  'invalid_code',
  'card_archived',
  'answer_not_found',
  'category_in_use',
  'status_in_use_or_initial',
  'status_key_taken',
  'transition_exists',
  'invalid_transition',
  'invalid_languages',
  'user_not_found',
  'already_member',
  'cannot_remove_owner',
  'slug_taken',
  'name_required',
  'invalid_collection',
  'forbidden',
  'invalid_status',
  'invalid_roles',
  'invalid_translations',
  'member_not_found',
  'collection_limit_reached',
  'transfer_pending',
  'not_a_moderator',
  'no_pending_transfer',
  'owner_must_transfer',
  'invalid_password',
] as const;

const KNOWN = new Set<string>(API_ERROR_CODES);

/** Transloco key of the message for a failed API call (never the raw `detail`). */
export function apiErrorKey(err: unknown): string {
  if (!(err instanceof HttpErrorResponse)) return 'errors.generic';
  if (err.status === 429) return 'errors.throttled';
  if (err.status === 0 || err.status >= 500) return 'errors.network';
  const code = err.error?.code;
  return typeof code === 'string' && KNOWN.has(code) ? `errors.${code}` : 'errors.generic';
}
