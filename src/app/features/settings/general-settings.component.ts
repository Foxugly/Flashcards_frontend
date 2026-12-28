import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { SelectModule } from '@openng/optimus-ui/select';
import { TabsModule } from '@openng/optimus-ui/tabs';
import { TextareaModule } from '@openng/optimus-ui/textarea';

import { ImagePlanSettingsComponent } from './image-plan-settings.component';
import { SettingsTab } from './settings-base';

@Component({
  selector: 'app-general-settings',
  standalone: true,
  imports: [FormsModule, ImagePlanSettingsComponent, TranslocoPipe, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, TabsModule, TextareaModule],
  template: `
    <form class="settings-form" (ngSubmit)="save()">
      @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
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
      @if (tabLanguages().length) {
        <p-tabs class="language-tabs" [value]="activeTab()" (valueChange)="tab = $any($event)">
          <p-tablist>
            @for (l of tabLanguages(); track l.code) {
              <p-tab [value]="l.code">{{ l.nativeName }}</p-tab>
            }
          </p-tablist>
          <p-tabpanels>
            @for (l of tabLanguages(); track l.code) {
              <p-tabpanel [value]="l.code">
                <div class="form-field">
                  <label [for]="'gen-name-' + l.code">{{ 'collections.name' | transloco }}</label>
                  <input pInputText [id]="'gen-name-' + l.code" [name]="'name-' + l.code" [(ngModel)]="names[l.code].name" />
                  <label [for]="'gen-desc-' + l.code">{{ 'settings.description' | transloco }}</label>
                  <textarea pTextarea [id]="'gen-desc-' + l.code" [name]="'desc-' + l.code" rows="2" [(ngModel)]="names[l.code].description"></textarea>
                </div>
              </p-tabpanel>
            }
          </p-tabpanels>
        </p-tabs>
      }
      <div class="form-field">
        <label for="gen-max-level">{{ 'collections.max_level' | transloco }}</label>
        <p-inputnumber inputId="gen-max-level" name="max_level" [(ngModel)]="maxLevel" [min]="1" [max]="10" [showButtons]="true" />
      </div>
      <div class="form-field">
        <label for="gen-code-prefix">{{ 'settings.code_prefix' | transloco }}</label>
        <input pInputText id="gen-code-prefix" name="code_prefix" [ngModel]="codePrefix" (ngModelChange)="codePrefix = upper($event)" maxlength="10" pattern="[A-Z0-9]{1,10}" />
      </div>
      <div class="form-field">
        <label for="gen-code-digits">{{ 'settings.code_digits' | transloco }}</label>
        <p-inputnumber inputId="gen-code-digits" name="code_digits" [(ngModel)]="codeDigits" [min]="1" [max]="6" [showButtons]="true" />
        <small class="meta-hint">{{ 'settings.code_digits_hint' | transloco }}</small>
      </div>
      <p class="meta-hint next-code">{{ 'settings.next_code' | transloco: { code: nextCode() } }}</p>
      <fieldset class="form-field play-settings">
        <legend>{{ 'settings.play' | transloco }}</legend>
        <label for="gen-slug">{{ 'collections.slug' | transloco }}</label>
        <input pInputText id="gen-slug" name="slug" [(ngModel)]="slug" (change)="slug = cleanSlug()" maxlength="80" autocapitalize="off" spellcheck="false" />
        @if (cleanSlug() !== ctx.slug()) {
          <small class="slug-warning" role="status">{{ 'settings.slug_warning' | transloco: { link: linkOf(cleanSlug()) } }}</small>
        } @else {
          <small class="meta-hint">{{ 'collections.slug_hint' | transloco }}</small>
        }
        <label for="gen-play-access">{{ 'settings.play_access' | transloco }}</label>
        <p-select inputId="gen-play-access" name="play_access" [options]="playOptions()" optionLabel="label" optionValue="value" [(ngModel)]="playAccess" />
        <small class="meta-hint">{{ 'settings.play_hint' | transloco }}</small>
        @if (playAccess !== 'closed') {
          <span class="form-check">
            <a [href]="playLink()" target="_blank" rel="noopener">{{ playLink() }}</a>
            <p-button class="play-copy" severity="secondary" [text]="true" size="small" [icon]="copied() ? 'pi pi-check' : 'pi pi-copy'" [label]="(copied() ? 'settings.copied' : 'settings.copy') | transloco" (onClick)="copyLink()" />
          </span>
        }
      </fieldset>
      <fieldset class="form-field image-settings">
        <legend>{{ 'settings.illustrations' | transloco }}</legend>
        <label for="gen-image-guidelines">{{ 'settings.image_guidelines' | transloco }}</label>
        <textarea pTextarea id="gen-image-guidelines" name="image_guidelines" rows="6" [(ngModel)]="imageGuidelines" maxlength="12000"></textarea>
        <small class="meta-hint">{{ 'settings.image_guidelines_hint' | transloco }}</small>
        <label for="gen-image-avoid">{{ 'settings.image_avoid' | transloco }}</label>
        <textarea pTextarea id="gen-image-avoid" name="image_avoid" rows="3" [(ngModel)]="imageAvoid" maxlength="2000"></textarea>
        <app-image-plan-settings />
      </fieldset>
      <p-button type="submit" class="settings-save" severity="success" icon="pi pi-check" [label]="'common.save' | transloco" [loading]="busy()" />
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class GeneralSettingsComponent extends SettingsTab implements OnInit {
  protected names: Record<string, { name: string; description: string }> = {};
  protected used: Record<string, boolean> = {};
  protected reference = 'fr';
  /** The language tab shown (falls back to the first language used). */
  protected tab = '';
  protected maxLevel = 3;
  protected codeDigits = 3;
  protected codePrefix = '';
  protected imageGuidelines = '';
  protected imageAvoid = '';
  protected playAccess = 'public';
  protected slug = '';
  private readonly router = inject(Router);
  protected readonly copied = signal(false);
  private lastNumber = 0;
  /** What is saved, as `now` writes it. */
  private base = '';

  ngOnInit(): void {
    const c = this.ctx.collection()!;
    for (const { code } of this.uiLanguages) {
      this.names[code] = { name: c.name[code] ?? '', description: c.description[code] ?? '' };
      this.used[code] = c.languages.includes(code);
    }
    this.reference = c.languages[0] ?? 'fr';
    this.tab = this.reference;
    this.maxLevel = c.max_level;
    this.codeDigits = c.code_digits;
    this.codePrefix = c.code_prefix;
    this.lastNumber = c.last_number;
    this.imageGuidelines = c.image_guidelines;
    this.imageAvoid = c.image_avoid;
    this.playAccess = c.play_access;
    this.slug = c.slug;
    this.base = this.now();
  }

  private now(): string {
    return JSON.stringify([this.names, this.used, this.reference, this.maxLevel, this.codeDigits, this.codePrefix, this.imageGuidelines, this.imageAvoid, this.playAccess, this.cleanSlug()]);
  }

  protected playOptions() {
    return ['public', 'account', 'closed'].map((value) => ({ value, label: this.i18n.translate('settings.play_' + value) }));
  }

  /** What to send to the players. */
  protected playLink(): string {
    return this.linkOf(this.ctx.slug());
  }

  protected linkOf(slug: string): string {
    return `${location.origin}/${slug}/play/`;
  }

  /** « Règles 2027 » → `regles-2027`; the saved one stays as it is. */
  protected cleanSlug(): string {
    if (this.slug === this.ctx.slug()) return this.slug;
    return this.slug.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  protected async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.playLink());
      this.copied.set(true);
    } catch {
      this.copied.set(false); // refused by the browser: the link itself is shown
    }
  }

  override unsaved(): boolean {
    return this.now() !== this.base;
  }

  /** The code the next card will get (prefix, digits and last number). */
  protected nextCode(): string {
    const n = String(this.lastNumber + 1).padStart(this.codeDigits || 1, '0');
    return `${this.codePrefix || '?'}-${n}`;
  }

  protected upper(value: string): string {
    return (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  /** One tab per language the collection uses, in the order of the choice above. */
  protected tabLanguages() {
    return this.uiLanguages.filter((l) => this.used[l.code]);
  }

  protected activeTab(): string {
    const codes: string[] = this.tabLanguages().map((l) => l.code);
    return codes.includes(this.tab) ? this.tab : (codes[0] ?? '');
  }

  protected referenceOptions() {
    return this.uiLanguages.filter((l) => this.used[l.code]).map((l) => ({ value: l.code, label: l.nativeName }));
  }

  protected save(): void {
    const others = this.uiLanguages.map((l) => l.code).filter((c) => this.used[c] && c !== this.reference);
    const sent = this.now();
    const slug = this.cleanSlug();
    const moved = slug !== this.ctx.slug();
    const languages = this.used[this.reference] ? [this.reference, ...others] : others;
    this.run(
      this.api.collectionsUpdate({
        slug: this.ctx.slug(),
        patchedCollectionPatch: {
          ...(moved ? { slug } : {}),
          languages,
          max_level: this.maxLevel,
          code_digits: this.codeDigits,
          code_prefix: this.codePrefix,
          image_guidelines: this.imageGuidelines,
          image_avoid: this.imageAvoid,
          play_access: this.playAccess,
          translations: this.names,
        },
      }),
      () => {
        this.base = sent;
        this.copied.set(false);
        // The page is under the former address: the new one loads the collection again.
        if (moved) void this.router.navigate(['/c', slug, 'settings'], { replaceUrl: true });
      },
      !moved,
    );
  }
}
