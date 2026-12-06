import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { MessageModule } from '@openng/optimus-ui/message';

import { CollectionContext } from '../../core/api/collection-context';
import { CategoriesSettingsComponent } from './categories-settings.component';
import { GeneralSettingsComponent } from './general-settings.component';
import { MembersSettingsComponent } from './members-settings.component';
import { StatusesSettingsComponent } from './statuses-settings.component';
import { TransitionsSettingsComponent } from './transitions-settings.component';

type Tab = 'general' | 'members' | 'categories' | 'statuses' | 'transitions';

/** `/c/:slug/settings`: the owner's settings, one tab per area. */
@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    TranslocoPipe, MessageModule, GeneralSettingsComponent, MembersSettingsComponent, CategoriesSettingsComponent,
    StatusesSettingsComponent, TransitionsSettingsComponent,
  ],
  template: `
    @if (!ctx.isOwner()) {
      <p-message severity="warn" [text]="'errors.forbidden' | transloco" />
    } @else {
      <nav class="settings-tabs" role="tablist">
        @for (t of tabs; track t) {
          <button type="button" role="tab" [attr.aria-selected]="tab() === t" [class.is-active]="tab() === t" (click)="tab.set(t)">
            {{ 'settings.tab_' + t | transloco }}
          </button>
        }
      </nav>
      @switch (tab()) {
        @case ('general') { <app-general-settings /> }
        @case ('members') { <app-members-settings /> }
        @case ('categories') { <app-categories-settings /> }
        @case ('statuses') { <app-statuses-settings /> }
        @case ('transitions') { <app-transitions-settings /> }
      }
    }
  `,
  styleUrl: './settings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  protected readonly ctx = inject(CollectionContext);
  protected readonly tabs: Tab[] = ['general', 'members', 'categories', 'statuses', 'transitions'];
  protected readonly tab = signal<Tab>('general');
}
