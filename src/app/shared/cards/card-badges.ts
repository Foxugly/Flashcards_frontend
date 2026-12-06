import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** A workflow status as a coloured pill (colour chosen by the collection owner). */
@Component({
  selector: 'app-status-tag',
  standalone: true,
  template: `<span class="status-tag" [style.--status-color]="color()">{{ label() }}</span>`,
  styles: `
    .status-tag {
      display: inline-flex; align-items: center; gap: .35rem; padding: .1rem .55rem;
      border-radius: 999px; font-size: .8rem; white-space: nowrap;
      border: 1px solid var(--status-color); color: var(--p-text-color);
    }
    .status-tag::before { content: ''; width: .5rem; height: .5rem; border-radius: 50%; background: var(--status-color); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusTagComponent {
  readonly label = input.required<string>();
  readonly color = input<string>('#64748B');
}

/** FR / NL / EN chips: filled = translated, outlined = missing. */
@Component({
  selector: 'app-lang-badges',
  standalone: true,
  imports: [TranslocoPipe],
  template: `
    @for (l of langs(); track l.code) {
      <span class="lang-badge" [class.is-missing]="!l.ok" [attr.title]="(l.ok ? 'cards.lang_ok' : 'cards.lang_missing') | transloco">{{ l.code.toUpperCase() }}</span>
    }
  `,
  styles: `
    :host { display: inline-flex; gap: .25rem; }
    .lang-badge { font-size: .7rem; padding: 0 .3rem; border-radius: .25rem; background: var(--p-primary-color); color: var(--p-primary-contrast-color); }
    .lang-badge.is-missing { background: transparent; color: var(--p-text-muted-color); border: 1px dashed var(--p-text-muted-color); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LangBadgesComponent {
  readonly complete = input.required<Record<string, boolean>>();
  protected readonly langs = computed(() => Object.entries(this.complete()).map(([code, ok]) => ({ code, ok })));
}
