import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { FileUpload, FileUploadModule } from '@openng/optimus-ui/fileupload';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { SelectModule } from '@openng/optimus-ui/select';
import { TagModule } from '@openng/optimus-ui/tag';
import { TextareaModule } from '@openng/optimus-ui/textarea';

import { DocumentDetail, DocumentOut } from '../../api';
import { SettingsTab } from './settings-base';

const POLL_MS = 5000;
/** The server refuses more (30 MB). */
const MAX_BYTES = 30 * 1024 * 1024;

/**
 * Reference documents of the collection. A PDF is transcribed to Markdown by Claude
 * (state « converting », progress in pages); the Markdown can then be corrected.
 * The cards are checked against these documents.
 */
@Component({
  selector: 'app-documents-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, DialogModule, FileUploadModule, InputTextModule, MessageModule, SelectModule, TagModule, TextareaModule],
  template: `
    @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
    <p class="meta-hint">{{ 'documents.intro' | transloco }}</p>
    @if (docs().length) {
      <table class="settings-table documents-table">
        <tbody>
          @for (d of docs(); track d.id) {
            <tr>
              <td><strong>{{ d.title }}</strong><br /><small class="meta-hint">{{ d.source_name }}</small></td>
              <td>{{ d.language.toUpperCase() }}</td>
              <td>
                @switch (d.state) {
                  @case ('converting') {
                    <p-tag severity="info" icon="pi pi-spin pi-spinner" [value]="'documents.converting' | transloco: { done: d.pages_done, total: d.pages }" />
                  }
                  @case ('failed') {
                    <p-tag severity="danger" [value]="'documents.failed' | transloco" [attr.title]="d.error" />
                  }
                  @default {
                    <p-tag severity="success" [value]="'documents.ready' | transloco: { n: d.length }" />
                  }
                }
              </td>
              <td class="documents-actions">
                @if (d.state === 'ready') {
                  <p-button class="document-open" icon="pi pi-file-edit" [text]="true" [label]="'documents.open' | transloco" (onClick)="open(d)" />
                }
                <p-button class="document-remove" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="'common.remove' | transloco" [disabled]="busy()" (onClick)="remove(d)" />
              </td>
            </tr>
          }
        </tbody>
      </table>
    } @else {
      <p class="documents-empty">{{ 'documents.empty' | transloco }}</p>
    }

    <form class="settings-form document-upload" (ngSubmit)="upload()">
      <h3 class="settings-subtitle">{{ 'documents.add' | transloco }}</h3>
      <div class="form-field">
        <label for="doc-title">{{ 'documents.title' | transloco }}</label>
        <input pInputText id="doc-title" name="title" [(ngModel)]="title" maxlength="200" />
      </div>
      <div class="form-field">
        <label for="doc-language">{{ 'documents.language' | transloco }}</label>
        <p-select inputId="doc-language" name="language" [options]="languageOptions()" optionLabel="label" optionValue="value" [(ngModel)]="language" />
      </div>
      <div class="form-field">
        <span class="form-label">{{ 'documents.file' | transloco }}</span>
        <p-fileupload #uploader mode="basic" name="file" [customUpload]="true" [auto]="false"
          accept="application/pdf,.pdf,.md,.txt,text/markdown,text/plain" [maxFileSize]="maxBytes"
          [chooseLabel]="'documents.choose' | transloco" chooseIcon="pi pi-paperclip"
          (onSelect)="pick($event.files)" (onClear)="file = null" (uploadHandler)="upload()" />
        <small class="meta-hint">{{ 'documents.file_hint' | transloco }}</small>
      </div>
      <p-button type="submit" class="document-add" severity="success" icon="pi pi-upload" [label]="'documents.upload' | transloco" [loading]="busy()" [disabled]="!file || !title.trim()" />
    </form>

    <p-dialog [header]="editing()?.title ?? ''" [visible]="!!editing()" (visibleChange)="$event || editing.set(null)" [modal]="true" [style]="{ width: 'min(60rem, 96vw)' }" appendTo="body">
      @if (editing(); as d) {
        <p class="meta-hint">{{ 'documents.markdown_hint' | transloco }}</p>
        <textarea pTextarea class="document-markdown" name="markdown" rows="24" [(ngModel)]="markdown" [attr.aria-label]="'documents.markdown' | transloco"></textarea>
        <div class="document-dialog-actions">
          <p-button severity="secondary" [outlined]="true" [label]="'common.cancel' | transloco" (onClick)="editing.set(null)" />
          <p-button class="document-save" severity="success" icon="pi pi-check" [label]="'common.save' | transloco" [loading]="busy()" [disabled]="markdown === d.markdown" (onClick)="save(d)" />
        </div>
      }
    </p-dialog>
  `,
  styles: `
    .documents-actions { white-space: nowrap; text-align: right; }
    .documents-empty { color: var(--p-text-muted-color); }
    .document-upload { margin-top: 1.5rem; }
    .document-upload p-fileupload { justify-self: start; }
    .document-markdown { width: 100%; font-family: ui-monospace, monospace; font-size: .85rem; }
    .document-dialog-actions { display: flex; justify-content: flex-end; gap: .5rem; margin-top: .75rem; }
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class DocumentsSettingsComponent extends SettingsTab implements OnInit {
  protected readonly docs = signal<DocumentOut[]>([]);
  protected readonly editing = signal<DocumentDetail | null>(null);
  protected title = '';
  protected language = '';
  protected file: File | null = null;
  protected markdown = '';
  protected readonly maxBytes = MAX_BYTES;
  private readonly uploader = viewChild<FileUpload>('uploader');
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    super();
    inject(DestroyRef).onDestroy(() => this.stopPolling());
  }

  ngOnInit(): void {
    this.language = this.ctx.collection()?.languages[0] ?? 'fr';
    this.refresh();
  }

  protected languageOptions() {
    return (this.ctx.collection()?.languages ?? []).map((l) => ({ value: l, label: l.toUpperCase() }));
  }

  private refresh(): void {
    this.api.documentsList({ slug: this.ctx.slug() }).subscribe((docs) => {
      this.docs.set(docs);
      this.stopPolling();
      // A conversion runs in the background: follow its progress.
      if (docs.some((d) => d.state === 'converting')) this.timer = setTimeout(() => this.refresh(), POLL_MS);
    });
  }

  private stopPolling(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  protected pick(files: File[] | FileList): void {
    this.file = files?.[0] ?? null;
    if (this.file && !this.title.trim()) this.title = this.file.name.replace(/\.[^.]+$/, '');
  }

  protected upload(): void {
    if (!this.file || !this.title.trim()) return;
    this.run(
      this.api.documentsCreate({ slug: this.ctx.slug(), file: this.file, title: this.title.trim(), language: this.language }),
      () => {
        this.file = null;
        this.title = '';
        this.uploader()?.clear();
        this.refresh();
      },
      false,
    );
  }

  protected open(d: DocumentOut): void {
    this.api.documentsRetrieve({ slug: this.ctx.slug(), docId: d.id }).subscribe((full) => {
      this.markdown = full.markdown;
      this.editing.set(full);
    });
  }

  protected save(d: DocumentDetail): void {
    this.run(
      this.api.documentsUpdate({ slug: this.ctx.slug(), docId: d.id, patchedDocumentPatch: { markdown: this.markdown } }),
      () => {
        this.editing.set(null);
        this.refresh();
      },
      false,
    );
  }

  protected remove(d: DocumentOut): void {
    this.ask('documents.remove_confirm', () =>
      this.run(this.api.documentsDelete({ slug: this.ctx.slug(), docId: d.id }), () => this.refresh(), false),
    );
  }
}
