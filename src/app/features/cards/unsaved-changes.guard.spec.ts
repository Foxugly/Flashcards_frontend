import { TestBed } from '@angular/core/testing';

import { featureTestProviders } from '../../../testing/feature-test.testing';
import { unsavedChangesGuard } from './unsaved-changes.guard';

function run(dirty: boolean, answer: boolean) {
  TestBed.configureTestingModule({ providers: featureTestProviders() });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(answer);
  const result = TestBed.runInInjectionContext(() =>
    unsavedChangesGuard({ hasUnsavedChanges: () => dirty }, null as never, null as never, null as never),
  );
  return { result, confirm };
}

describe('unsavedChangesGuard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lets a clean editor go without asking', () => {
    const { result, confirm } = run(false, false);
    expect(result).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks when there are unsaved changes and follows the answer', () => {
    expect(run(true, false).result).toBe(false);
    TestBed.resetTestingModule();
    expect(run(true, true).result).toBe(true);
  });
});
