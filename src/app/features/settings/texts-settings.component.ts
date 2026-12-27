import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { TextareaModule } from '@openng/optimus-ui/textarea';

import { PresetEnum } from '../../api';
import { SettingsTab } from './settings-base';

const TEXT_MAX = 6000;
const PRESETS = Object.values(PresetEnum);
/** What each text is for; one the screen does not know goes last. */
const GROUPS: readonly { key: string; texts: readonly string[] }[] = [
  { key: 'who', texts: ['audience'] },
  { key: 'scene', texts: ['on_decor', 'keep_lines', 'markers', 'marked_scene', 'scale', 'only_the_scene', 'retouch'] },
  { key: 'decor', texts: ['decor', 'decor_photo', 'decor_empty'] },
  { key: 'plan', texts: ['plan_generation', 'plan_retouch'] },
  { key: 'checks', texts: ['image_check_look', 'image_check', 'image_check_fine', 'scene_check', 'card_check'] },
];

/** The fixed parts of the prompts: from a template, each one changed or put back on its own. */
@Component({
  selector: 'app-texts-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, MessageModule, TextareaModule],
  template: `
    @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
    <p>{{ 'texts.hint' | transloco }}</p>
    <label class="texts-preset">{{ 'texts.preset' | transloco }}
      <select id="texts-preset" [disabled]="busy()" (change)="setPreset($any($event.target))">
        @for (p of presets; track p) { <option [value]="p" [selected]="p === preset()">{{ 'texts.preset_' + p | transloco }}</option> }
      </select>
    </label>
    @for (g of groups(); track g.key) {
      <details class="texts-group" [attr.data-group]="g.key" [open]="g.key === 'who'">
        <summary>{{ 'texts.group_' + g.key | transloco }} @if (g.changed) { <span class="texts-changed">{{ 'texts.changed_count' | transloco: { n: g.changed } }}</span> }</summary>
        @for (t of g.texts; track t.key) {
          <div class="texts-item" [attr.data-key]="t.key">
            <label [for]="'text-' + t.key">{{ 'texts.' + t.key | transloco }} @if (t.changed) { <span class="texts-changed">{{ 'texts.changed' | transloco }}</span> }</label>
            <textarea pTextarea [id]="'text-' + t.key" [rows]="rows(t.key, t.text)" [attr.maxlength]="max" [ngModel]="drafts()[t.key] ?? t.text" (ngModelChange)="write(t.key, $event)"></textarea>
            <div class="texts-actions">
              @if (t.changed) {
                <p-button class="texts-reset" icon="pi pi-undo" severity="secondary" [text]="true" size="small" [label]="'texts.reset' | transloco" [disabled]="busy()" (onClick)="reset(t.key)" />
              }
              @if (isDirty(t.key, t.text)) {
                <p-button class="texts-cancel" severity="secondary" [text]="true" size="small" [label]="'common.cancel' | transloco" (onClick)="forget(t.key)" />
                <p-button class="texts-save" severity="success" icon="pi pi-check" size="small" [label]="'common.save' | transloco" [loading]="busy()" (onClick)="save(t.key)" />
              }
            </div>
          </div>
        }
      </details>
    }
  `,
  styles: `
    .texts-preset { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; margin-bottom: 1rem; font-weight: 600; }
    .texts-preset select { padding: .5rem; font: inherit; color: inherit; background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: .4rem; }
    .texts-group { border: 1px solid var(--p-content-border-color); border-radius: .5rem; margin-bottom: .75rem; padding: 0 .9rem; }
    .texts-group summary { padding: .8rem 0; cursor: pointer; font-weight: 600; }
    .texts-item { display: grid; gap: .3rem; padding-bottom: 1rem; }
    .texts-item textarea { width: 100%; }
    .texts-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .4rem; }
    .texts-changed { margin-left: .4rem; padding: .05rem .5rem; border: 1px solid var(--p-primary-color); border-radius: 1rem; color: var(--p-primary-color); font-size: .75rem; font-weight: 400; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TextsSettingsComponent extends SettingsTab {
  protected readonly max = TEXT_MAX;
  protected readonly presets = PRESETS;
  protected readonly preset = computed(() => this.ctx.collection()?.preset);
  /** What is typed and not saved yet. */
  protected readonly drafts = signal<Record<string, string>>({});
  protected readonly groups = computed(() => {
    const all = this.ctx.collection()?.ai_texts ?? [];
    const known = new Set(GROUPS.flatMap((g) => g.texts));
    return GROUPS.map((g, i) => {
      const last = i === GROUPS.length - 1;
      const texts = all.filter((t) => g.texts.includes(t.key) || (last && !known.has(t.key)));
      return { key: g.key, texts, changed: texts.filter((t) => t.changed).length };
    }).filter((g) => g.texts.length);
  });

  protected rows(key: string, text: string): number {
    return key === 'audience' ? 1 : Math.min(14, Math.max(3, Math.ceil(text.length / 110) + text.split('\n').length));
  }

  protected isDirty(key: string, saved: string): boolean {
    return (this.drafts()[key] ?? saved) !== saved;
  }

  override unsaved(): boolean {
    return (this.ctx.collection()?.ai_texts ?? []).some((t) => this.isDirty(t.key, t.text));
  }

  protected write(key: string, text: string): void {
    this.drafts.update((d) => ({ ...d, [key]: text }));
  }

  protected forget(key: string): void {
    this.drafts.update(({ [key]: _, ...others }) => others);
  }

  protected save(key: string): void {
    this.send({ ai_texts: { [key]: this.drafts()[key] } }, () => this.forget(key));
  }

  protected reset(key: string): void {
    this.ask('texts.reset_confirm', () => this.send({ ai_texts: { [key]: null } }, () => this.forget(key)));
  }

  protected setPreset(select: HTMLSelectElement): void {
    const preset = select.value as PresetEnum;
    // Until it is confirmed and saved, the list shows what is in service.
    select.value = this.preset() ?? '';
    this.ask('texts.preset_confirm', () => this.send({ preset }));
  }

  private send(patchedCollectionPatch: { preset?: PresetEnum; ai_texts?: Record<string, string | null> }, done?: () => void): void {
    this.run(
      this.api.collectionsUpdate({ slug: this.ctx.slug(), patchedCollectionPatch: patchedCollectionPatch as never }),
      (collection) => {
        this.ctx.collection.set(collection);
        done?.();
      },
      false,
    );
  }
}
