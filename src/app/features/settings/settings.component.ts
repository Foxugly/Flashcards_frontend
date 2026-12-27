import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { MessageModule } from '@openng/optimus-ui/message';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { Tabs, TabsModule } from '@openng/optimus-ui/tabs';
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
import { UnsavedSettings } from './unsaved-settings';

const PAGES = ['options', 'categories', 'workflow', 'members', 'documents'] as const;
/** What the illustrations are made of, in the order it is used. */
export const ILLUSTRATIONS = ['terrain', 'decors', 'elements', 'texts'] as const;
const GROUP = 'illustrations';
export const SETTINGS_TABS = [...PAGES, ...ILLUSTRATIONS] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
type Step = (typeof ILLUSTRATIONS)[number];
const LAST_KEY = 'flashcards.settings.illustrations';

function asTab(value: string | null): SettingsTab {
  return SETTINGS_TABS.includes(value as SettingsTab) ? (value as SettingsTab) : 'options';
}

function isStep(value: string | null): value is Step {
  return ILLUSTRATIONS.includes(value as Step);
}

/**
 * `/c/:slug/settings`: the collection screen for its owner (spec §11), six
 * Optimus tabs — Options, Catégories, Statuts et workflow, Membres, Documents de référence, Illustrations — the
 * last one with its own pages: Terrain, Décors, Éléments, Consignes. The page shown lives in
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
      <p-tabs #bar [value]="group()" (valueChange)="select($event, bar)">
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
          <p-tabpanel value="illustrations">
            @if (step(); as current) {
              <nav class="settings-steps" [attr.aria-label]="'settings.tab_illustrations' | transloco">
                @for (s of steps; track s; let last = $last) {
                  <button type="button" [attr.data-step]="s" [attr.aria-current]="s === current ? 'page' : null" (click)="leaveFor(s)">{{ 'settings.tab_' + s | transloco }}</button>
                  @if (!last) { <i class="pi pi-angle-right" aria-hidden="true"></i> }
                }
              </nav>
              @switch (current) {
                @case ('terrain') { <app-terrain-settings /> }
                @case ('decors') { <app-decors-settings /> }
                @case ('elements') {
                  <app-elements-settings />
                  <h2 class="settings-subtitle">{{ 'shapes.title' | transloco }}</h2>
                  <app-shapes-settings />
                  <h2 class="settings-subtitle">{{ 'levels.title' | transloco }}</h2>
                  <app-levels-settings />
                }
                @case ('texts') { <app-texts-settings /> }
              }
            }
          </p-tabpanel>
        </p-tabpanels>
      </p-tabs>
    }
  `,
  styleUrl: './settings.scss',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  protected readonly ctx = inject(CollectionContext);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly unsaved = inject(UnsavedSettings);
  private readonly confirmService = inject(ConfirmationService);
  private readonly i18n = inject(TranslocoService);
  protected readonly tabs = [...PAGES, GROUP] as const;
  protected readonly steps = ILLUSTRATIONS;
  private readonly query = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('tab'))), {
    initialValue: this.route.snapshot.queryParamMap.get('tab'),
  });
  protected readonly tab = computed(() => asTab(this.query()));

  protected readonly step = computed(() => {
    const tab = this.tab();
    return isStep(tab) ? tab : null;
  });
  protected readonly group = computed(() => (this.step() ? GROUP : this.tab()));

  constructor() {
    effect(() => {
      const step = this.step();
      if (step) remember(step);
    });
  }

  /** For the guard of the route. */
  hasUnsavedChanges(): boolean {
    return this.unsaved.any();
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }

  /** The bar has already moved: it comes back, and follows the address once one has left. */
  protected select(value: string | number | undefined, bar: Tabs): void {
    if (value === this.group()) return;
    bar.value.set(this.group());
    this.leaveFor(value === GROUP ? lastStep() : asTab(String(value ?? '')));
  }

  protected leaveFor(tab: SettingsTab): void {
    if (tab === this.tab()) return;
    if (!this.hasUnsavedChanges()) return this.go(tab);
    this.confirmService.confirm({
      message: this.i18n.translate('decors.leave_confirm'),
      acceptLabel: this.i18n.translate('common.confirm'),
      rejectLabel: this.i18n.translate('common.cancel'),
      accept: () => this.go(tab),
    });
  }

  private go(tab: SettingsTab): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'options' ? null : tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

/** The page of the illustrations that was open last, on this device. */
function lastStep(): Step {
  try {
    const last = localStorage.getItem(LAST_KEY);
    return isStep(last) ? last : ILLUSTRATIONS[0];
  } catch {
    return ILLUSTRATIONS[0];
  }
}

function remember(step: Step): void {
  try {
    localStorage.setItem(LAST_KEY, step);
  } catch {
    // Private browsing: it starts with the first one.
  }
}
