import { HttpErrorResponse } from '@angular/common/http';

/** API error codes with their own message (Flashcards_server services). */
export const API_ERROR_CODES = [
  'transition_not_allowed',
  'status_needs_correct_answer',
  'card_not_publishable',
  'invalid_image',
  'image_too_large',
  'image_format',
  'image_too_many_pixels',
  'invalid_code_digits',
  'invalid_code_prefix',
  'number_taken',
  'invalid_number',
  'ai_not_configured',
  'ai_unavailable',
  'ai_refused',
  'ai_bad_output',
  'invalid_draft',
  'empty_instruction',
  'invalid_reference',
  'invalid_image_prompt',
  'invalid_image_guidelines',
  'invalid_image_avoid',
  'invalid_title',
  'invalid_document',
  'document_too_large',
  'document_exists',
  'document_converting',
  'no_reference_documents',
  'check_running',
  'no_cards',
  'documents_too_large',
  'language_not_in_collection',
  'category_not_in_collection',
  'level_out_of_range',
  'level_in_use',
  'invalid_landmarks',
  'landmarks_impossible',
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
  'image_ai_not_configured',
  'image_ai_refused',
  'image_ai_unavailable',
  'image_scene_missing',
  'invalid_markers',
  'invalid_marker_elements',
  'invalid_marker_shapes',
  'shape_in_use',
  'invalid_marker_levels',
  'level_in_use',
  'invalid_landmarks',
  'landmarks_impossible',
  'invalid_preset',
  'invalid_ai_texts',
  'invalid_preset',
  'invalid_terrain',
  'terrain_locked',
  'markers_incomplete',
  'markers_need_view',
  'image_running',
  'image_not_retouchable',
  'image_not_ready',
  'interrupted',
  'invalid_view',
  'invalid_decor',
  'decor_name_taken',
  'too_many_decors',
  'decor_image_not_ready',
  'decor_not_in_collection',
  'decor_not_ready',
  'batch_running',
  'batch_empty',
  'not_found',
] as const;

const KNOWN = new Set<string>(API_ERROR_CODES);

/** Same, for an error code stored by the server (a failed background job). */
export function errorCodeKey(code: string): string {
  return KNOWN.has(code) ? `errors.${code}` : 'errors.generic';
}

/** Transloco key of the message for a failed API call (never the raw `detail`). */
export function apiErrorKey(err: unknown): string {
  if (!(err instanceof HttpErrorResponse)) return 'errors.generic';
  if (err.status === 429) return 'errors.throttled';
  // A known code wins, even on a 5xx (the AI errors are 502/503 with a code).
  const code = err.error?.code;
  if (typeof code === 'string' && KNOWN.has(code)) return `errors.${code}`;
  if (err.status === 0 || err.status >= 500) return 'errors.network';
  return 'errors.generic';
}
