import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import { MarkerLevel } from '../../api';
import { OwnNamePipe } from '../../shared/i18n/own-name';
import { NAME_MAX } from '../cards/decor-markers';
import { SettingsTab } from './settings-base';
import { newKey } from './shapes-settings.component';

/** The server's numbers (`apps/illustrations/shapes.py`). */
export const LEVELS_MAX = 12;
const Z = [-10, 20] as const;

/** The heights where shapes stand: the water, the edge, a stage. Without a height: the ground of the terrain. */
@Component({
  selector: 'app-levels-settings',
  standalone: true,
  imports: [TranslocoPipe, ButtonModule, InputTextModule, MessageModule, OwnNamePipe],
  template: `
    @if (errorKey(); as key) { <p-message class="level-error" severity="error" role="alert">{{ key | transloco }} {{ usedBy() }}</p-message> }
    <p>{{ 'levels.hint' | transloco }}</p>
    <table class="settings-table">
      <thead><tr><th>{{ 'settings.name' | transloco }}</th><th>{{ 'levels.height' | transloco }}</th><th>{{ 'levels.hides' | transloco }}</th><th></th></tr></thead>
      <tbody>
        @for (l of levels(); track l.key) {
          <tr class="level-row" [attr.data-key]="l.key">
            <td><input pInputText class="level-name" [attr.maxlength]="nameMax" [attr.aria-label]="'settings.name' | transloco" [value]="l | ownName" (change)="rename(l, $any($event.target))" /></td>
            <td><input pInputText class="level-z" type="number" [min]="z[0]" [max]="z[1]" step="0.05" [attr.aria-label]="'levels.height' | transloco" [placeholder]="ground()" [value]="l.z ?? ''" (change)="raise(l, $any($event.target))" /></td>
            <td><input class="level-hides" type="checkbox" [attr.aria-label]="'levels.hides' | transloco" [checked]="l.hides" (change)="update(l, { hides: $any($event.target).checked })" /></td>
            <td class="settings-row-actions">
              <p-button class="level-delete" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="('common.delete' | transloco) + ' ' + (l | ownName)" [disabled]="busy() || levels().length < 2" (onClick)="remove(l)" />
            </td>
          </tr>
        }
      </tbody>
      @if (levels().length < max) {
        <tfoot>
          <tr class="settings-add-row">
            <td colspan="3"><input #name pInputText id="level-new-name" [attr.maxlength]="nameMax" [attr.aria-label]="'settings.name' | transloco" [placeholder]="'levels.name_hint' | transloco" (keydown.enter)="add(name)" /></td>
            <td class="settings-row-actions"><p-button class="level-add" severity="success" icon="pi pi-plus" [label]="'common.add' | transloco" [loading]="busy()" (onClick)="add(name)" /></td>
          </tr>
        </tfoot>
      }
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelsSettingsComponent extends SettingsTab {
  protected readonly max = LEVELS_MAX;
  protected readonly nameMax = NAME_MAX;
  protected readonly z = Z;
  protected readonly levels = computed(() => this.ctx.collection()?.marker_levels ?? []);
  /** The height of a level that has none. */
  protected readonly ground = computed(() => String(this.ctx.collection()?.terrain.ground.z ?? 0));
  /** The shapes that keep a level from being deleted. */
  protected readonly usedBy = computed(() => (this.errorKey() === 'errors.level_in_use' ? this.errorDetail().replace(/^[^:]*: /, '') : ''));

  protected add(input: HTMLInputElement): void {
    const name = input.value.trim();
    if (!name || this.busy()) return;
    this.send([...this.levels(), { key: newKey(), name, z: 0, hides: false }], () => (input.value = ''));
  }

  protected rename(level: MarkerLevel, input: HTMLInputElement): void {
    const name = input.value.trim();
    if (name) this.update(level, this.renamed(level, name));
    else input.value = this.nameOf(level);
  }

  /** Empty: at the ground of the terrain. */
  protected raise(level: MarkerLevel, input: HTMLInputElement): void {
    const z = input.value === '' ? null : Number(input.value);
    if (input.validity.badInput || (z !== null && !(z >= Z[0] && z <= Z[1]))) input.value = String(level.z ?? '');
    else this.update(level, { z });
  }

  protected update(level: MarkerLevel, over: Partial<MarkerLevel>): void {
    this.send(this.levels().map((l) => (l.key === level.key ? { ...l, ...over } : l)));
  }

  protected remove(level: MarkerLevel): void {
    this.ask('levels.delete_confirm', () => this.send(this.levels().filter((l) => l.key !== level.key)));
  }

  private send(marker_levels: MarkerLevel[], done?: () => void): void {
    this.run(
      this.api.collectionsUpdate({ slug: this.ctx.slug(), patchedCollectionPatch: { marker_levels } }),
      (collection) => {
        this.ctx.collection.set(collection);
        done?.();
      },
      false,
    );
  }
}
