import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Leaving an editor with unsaved edits asks first (the one allowed window.confirm). */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !component.hasUnsavedChanges() || window.confirm(inject(TranslocoService).translate('cards.leave_unsaved'));
