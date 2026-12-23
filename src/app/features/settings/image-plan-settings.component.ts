import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';

import { SettingsTab } from './settings-base';

const MAX_BYTES = 5 * 1024 * 1024;
/** No SVG: the image generator does not read it. */
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** The collection's reference plan, sent with every illustration; saved at once. */
@Component({
  selector: 'app-image-plan-settings',
  standalone: true,
  imports: [TranslocoPipe, ButtonModule, MessageModule],
  template: `
    <div class="image-plan">
      <span class="field-label">{{ 'settings.image_plan' | transloco }}</span>
      @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
      @if (ctx.collection()?.image_plan_url; as url) {
        <a [href]="url" target="_blank" rel="noopener"><img [src]="url" [alt]="'settings.image_plan' | transloco" /></a>
      }
      <div class="settings-inline">
        <label class="p-button p-button-outlined p-button-sm" [class.p-disabled]="busy()">
          <i class="pi pi-upload"></i> {{ 'cards.upload_image' | transloco }}
          <input type="file" [accept]="accept" hidden (change)="upload($event)" [disabled]="busy()" />
        </label>
        @if (ctx.collection()?.image_plan_url) {
          <p-button type="button" class="image-plan-remove" icon="pi pi-trash" severity="danger" [text]="true" size="small" [label]="'common.remove' | transloco" [disabled]="busy()" (onClick)="remove()" />
        }
      </div>
      <small class="meta-hint">{{ 'settings.image_plan_hint' | transloco }}</small>
    </div>
  `,
  styles: `
    .image-plan { display: grid; gap: var(--space-2, .5rem); }
    .image-plan img { max-width: min(100%, 24rem); height: auto; border: 1px solid var(--p-content-border-color); border-radius: .5rem; }
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class ImagePlanSettingsComponent extends SettingsTab {
  protected readonly accept = TYPES.join(',');

  protected upload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    // An empty type (unknown to the OS) is left to the server, which reads the bytes.
    if (file.type && !TYPES.includes(file.type)) {
      this.errorKey.set('settings.image_plan_format');
      return;
    }
    if (file.size > MAX_BYTES) {
      this.errorKey.set('errors.image_too_large');
      return;
    }
    this.run(this.api.collectionsImagePlanUpload({ slug: this.ctx.slug(), image: file }));
  }

  protected remove(): void {
    this.ask('settings.image_plan_remove_confirm', () =>
      this.run(this.api.collectionsImagePlanDelete({ slug: this.ctx.slug() })),
    );
  }
}
