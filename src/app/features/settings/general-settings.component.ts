import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { SelectModule } from '@openng/optimus-ui/select';
import { TextareaModule } from '@openng/optimus-ui/textarea';

import { SettingsTab } from './settings-base';

@Component({
  selector: 'app-general-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, TextareaModule],
  template: `
    <form class="settings-form" (ngSubmit)="save()">
      @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
      @for (l of uiLanguages; track l.code) {
        <div class="form-field">
          <label [for]="'gen-name-' + l.code">{{ 'collections.name' | transloco }} ({{ l.code.toUpperCase() }})</label>
          <input pInputText [id]="'gen-name-' + l.code" [name]="'name-' + l.code" [(ngModel)]="names[l.code].name" />
          <label [for]="'gen-desc-' + l.code">{{ 'settings.description' | transloco }} ({{ l.code.toUpperCase() }})</label>
          <textarea pTextarea [id]="'gen-desc-' + l.code" [name]="'desc-' + l.code" rows="2" [(ngModel)]="names[l.code].description"></textarea>
        </div>
      }
      <fieldset class="form-field">
        <legend>{{ 'collections.languages' | transloco }}</legend>
        @for (l of uiLanguages; track l.code) {
          <span class="form-check">
            <p-checkbox [inputId]="'gen-lang-' + l.code" [name]="'lang-' + l.code" [binary]="true" [(ngModel)]="used[l.code]" />
            <label [for]="'gen-lang-' + l.code">{{ l.nativeName }}</label>
          </span>
        }
        <label for="gen-reference">{{ 'settings.reference_language' | transloco }}</label>
        <p-select inputId="gen-reference" name="reference" [options]="referenceOptions()" optionLabel="label" optionValue="value" [(ngModel)]="reference" />
        <small class="meta-hint">{{ 'settings.languages_hint' | transloco }}</small>
      </fieldset>
      <div class="form-field">
        <label for="gen-max-level">{{ 'collections.max_level' | transloco }}</label>
        <p-inputnumber inputId="gen-max-level" name="max_level" [(ngModel)]="maxLevel" [min]="1" [max]="10" [showButtons]="true" />
      </div>
      <div class="form-field">
        <label for="gen-code-digits">{{ 'settings.code_digits' | transloco }}</label>
        <p-inputnumber inputId="gen-code-digits" name="code_digits" [(ngModel)]="codeDigits" [min]="1" [max]="6" [showButtons]="true" />
        <small class="meta-hint">{{ 'settings.code_digits_hint' | transloco }}</small>
      </div>
      <p-button type="submit" class="settings-save" severity="success" icon="pi pi-check" [label]="'common.save' | transloco" [loading]="busy()" />
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class GeneralSettingsComponent extends SettingsTab implements OnInit {
  protected names: Record<string, { name: string; description: string }> = {};
  protected used: Record<string, boolean> = {};
  protected reference = 'fr';
  protected maxLevel = 3;
  protected codeDigits = 3;

  ngOnInit(): void {
    const c = this.ctx.collection()!;
    for (const { code } of this.uiLanguages) {
      this.names[code] = { name: c.name[code] ?? '', description: c.description[code] ?? '' };
      this.used[code] = c.languages.includes(code);
    }
    this.reference = c.languages[0] ?? 'fr';
    this.maxLevel = c.max_level;
    this.codeDigits = c.code_digits;
  }

  protected referenceOptions() {
    return this.uiLanguages.filter((l) => this.used[l.code]).map((l) => ({ value: l.code, label: l.nativeName }));
  }

  protected save(): void {
    const others = this.uiLanguages.map((l) => l.code).filter((c) => this.used[c] && c !== this.reference);
    const languages = this.used[this.reference] ? [this.reference, ...others] : others;
    this.run(
      this.api.collectionsUpdate({
        slug: this.ctx.slug(),
        patchedCollectionPatch: { languages, max_level: this.maxLevel, code_digits: this.codeDigits, translations: this.names },
      }),
    );
  }
}
