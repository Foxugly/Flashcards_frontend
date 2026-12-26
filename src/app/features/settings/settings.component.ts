import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { MessageModule } from '@openng/optimus-ui/message';
import { TabsModule } from '@openng/optimus-ui/tabs';
import { map } from 'rxjs';

import { CollectionContext } from '../../core/api/collection-context';
import { CategoriesSettingsComponent } from './categories-settings.component';
import { DecorsSettingsComponent } from './decors-settings.component';
import { ElementsSettingsComponent } from './elements-settings.component';
import { DocumentsSettingsComponent } from './documents-settings.component';
import { GeneralSettingsComponent } from './general-settings.component';
import { MembersSettingsComponent } from './members-settings.component';
import { LevelsSettingsComponent } from './levels-settings.component';
import { ShapesSettingsComponent } from './shapes-settings.component';
import { StatusesSettingsComponent } from './statuses-settings.component';
import { TerrainSettingsComponent } from './terrain-settings.component';
import { TextsSettingsComponent } from './texts-settings.component';
import { TransitionsSettingsComponent } from './transitions-settings.component';

export const SETTINGS_TABS = ['options', 'categories', 'workflow', 'members', 'documents', 'decors', 'terrain', 'elements', 'texts'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

function asTab(value: string | null): SettingsTab {
  return SETTINGS_TABS.includes(value as SettingsTab) ? (value as SettingsTab) : 'options';
}

/**
 * `/c/:slug/settings`: the collection screen for its owner (spec §11), nine
 * Optimus tabs — Options, Catégories, Statuts et workflow, Membres, Documents de référence, Décors, Terrain, Éléments, Consignes. The active tab lives in
 * `?tab=` (PushIT model) so it can be linked to and survives a reload.
 */
@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    TranslocoPipe, MessageModule, TabsModule, GeneralSettingsComponent, MembersSettingsComponent,
    CategoriesSettingsComponent, StatusesSettingsComponent, TransitionsSettingsComponent, DocumentsSettingsComponent,
    DecorsSettingsComponent, ElementsSettingsComponent, LevelsSettingsComponent, ShapesSettingsComponent, TerrainSettingsComponent, TextsSettingsComponent,
  ],
  template: `
    @if (!ctx.isOwner()) {
      <p-message severity="warn" [text]="'errors.forbidden' | transloco" />
    } @else {
      <p-tabs [value]="tab()" (valueChange)="select($event)">
        <p-tablist>
          @for (t of tabs; track t) {
            <p-tab [value]="t">{{ 'settings.tab_' + t | transloco }}</p-tab>
          }
        </p-tablist>
        <p-tabpanels>
          <p-tabpanel value="options">
            @if (tab() === 'options') {
              <app-general-settings />
            }
          </p-tabpanel>
          <p-tabpanel value="categories">
            @if (tab() === 'categories') {
              <app-categories-settings />
            }
          </p-tabpanel>
          <p-tabpanel value="workflow">
            @if (tab() === 'workflow') {
              <h2 class="settings-subtitle">{{ 'settings.tab_statuses' | transloco }}</h2>
              <app-statuses-settings />
              <h2 class="settings-subtitle">{{ 'settings.tab_transitions' | transloco }}</h2>
              <app-transitions-settings />
            }
          </p-tabpanel>
          <p-tabpanel value="members">
            @if (tab() === 'members') {
              <app-members-settings />
            }
          </p-tabpanel>
          <p-tabpanel value="documents">
            @if (tab() === 'documents') {
              <app-documents-settings />
            }
          </p-tabpanel>
          <p-tabpanel value="decors">
            @if (tab() === 'decors') {
              <app-decors-settings />
            }
          </p-tabpanel>
          <p-tabpanel value="terrain">
            @if (tab() === 'terrain') {
              <app-terrain-settings />
            }
          </p-tabpanel>
          <p-tabpanel value="elements">
            @if (tab() === 'elements') {
              <app-elements-settings />
              <h2 class="settings-subtitle">{{ 'shapes.title' | transloco }}</h2>
              <app-shapes-settings />
              <h2 class="settings-subtitle">{{ 'levels.title' | transloco }}</h2>
              <app-levels-settings />
            }
          </p-tabpanel>
          <p-tabpanel value="texts">
            @if (tab() === 'texts') {
              <app-texts-settings />
            }
          </p-tabpanel>
        </p-tabpanels>
      </p-tabs>
    }
  `,
  styleUrl: './settings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  protected readonly ctx = inject(CollectionContext);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly tabs = SETTINGS_TABS;
  private readonly query = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('tab'))), {
    initialValue: this.route.snapshot.queryParamMap.get('tab'),
  });
  protected readonly tab = computed(() => asTab(this.query()));

  protected select(value: string | number | undefined): void {
    const tab = asTab(String(value ?? ''));
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'options' ? null : tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
