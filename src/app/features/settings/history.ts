import { computed, signal } from '@angular/core';

const STEPS_MAX = 100;

/** What a draft was, step by step: `record` each state it takes, `undo` and `redo` give the one to go to. */
export class History<T> {
  private readonly past = signal<readonly T[]>([]);
  private readonly future = signal<readonly T[]>([]);
  private field = '';
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);

  constructor(private now: T) {}

  /** Changes in a row with the same `field` (a name being typed) are one step. */
  record(next: T, field = ''): void {
    if (next === this.now) return;
    if (!field || field !== this.field) this.past.update((past) => [...past, this.now].slice(-STEPS_MAX));
    this.future.set([]);
    this.now = next;
    this.field = field;
  }

  /** The next change is a step of its own. */
  seal(): void {
    this.field = '';
  }

  undo(): T | undefined {
    return this.go(this.past, this.future);
  }

  redo(): T | undefined {
    return this.go(this.future, this.past);
  }

  clear(now: T): void {
    this.past.set([]);
    this.future.set([]);
    this.now = now;
    this.seal();
  }

  private go(from: typeof this.past, to: typeof this.past): T | undefined {
    if (!from().length) return undefined;
    const next = from()[from().length - 1];
    from.update((all) => all.slice(0, -1));
    to.update((all) => [...all, this.now]);
    this.now = next;
    this.seal();
    return next;
  }
}
