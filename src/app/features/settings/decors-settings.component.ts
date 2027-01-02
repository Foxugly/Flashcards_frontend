import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { Subject, Subscription, catchError, of, switchMap, timer } from 'rxjs';

import { DecorOut, DecorView, Landmarks } from '../../api';
import { errorCodeKey } from '../../shared/cards/api-errors';
import { asDataUrl } from '../../shared/cards/data-url';
import { sameView } from './decor-viewpoint';
import { OwnNamePipe, nameIn } from '../../shared/i18n/own-name';
import { ImageLegendComponent } from '../../shared/cards/image-legend';
import { DecorViewpointComponent } from './decor-viewpoint.component';
import { PhotoMarksComponent } from './photo-marks.component';
import { SettingsTab } from './settings-base';

const POLL_MS = 3000;
const PREVIEW_MS = 200;
const MAX_BYTES = 5 * 1024 * 1024;
/** No SVG: the image generator does not read it. */
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * The collection's backdrops. A card's scene is drawn on the validated image of its
 * decor: a new text, view or try changes nothing until the owner validates it.
 */
@Component({
  selector: 'app-decors-settings',
  standalone: true,
  imports: [DatePipe, FormsModule, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, OwnNamePipe, TextareaModule, DecorViewpointComponent, ImageLegendComponent, PhotoMarksComponent],
  templateUrl: './decors-settings.component.html',
  styleUrl: './decors-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecorsSettingsComponent extends SettingsTab {
  protected readonly accept = TYPES.join(',');

  protected readonly decors = signal<DecorOut[] | null>(null);
  protected readonly openId = signal<number | null>(null);
  protected readonly imageId = signal<number | null>(null);
  /** As shown in `lang`. */
  protected readonly name = signal('');
  private lang = '';
  protected readonly prompt = signal('');
  protected readonly view = signal<DecorView | null>(null);
  /** How the owner's picture is measured. */
  protected readonly marks = signal<Landmarks | null>(null);
  protected readonly viewOpen = signal(false);
  protected readonly preview = signal<string | null>(null);
  protected readonly drawing = signal(false);
  protected readonly newName = signal('');

  protected readonly decor = computed(() => this.decors()?.find((d) => d.id === this.openId()) ?? null);
  protected readonly versions = computed(() => {
    const ready = (this.decor()?.images ?? []).filter((i) => i.state === 'ready' && i.url);
    return ready.map((image, i) => ({ ...image, number: ready.length - i }));
  });
  protected readonly shown = computed(() => {
    const all = this.versions();
    return all.find((i) => i.id === this.imageId()) ?? all.find((i) => i.current) ?? all[0] ?? null;
  });
  protected readonly running = computed(() => !!this.decor()?.images.some((i) => i.state === 'running'));
  protected readonly failure = computed(() => {
    const last = this.decor()?.images[0];
    return last?.state === 'failed' ? errorCodeKey(last.error) : null;
  });
  protected readonly dirty = computed(() => {
    const d = this.decor();
    if (!d) return false;
    return this.name().trim() !== nameIn(d, this.lang) || this.prompt() !== d.prompt || !sameView(this.view(), d.view) || this.marksDirty(d);
  });

  private timer: ReturnType<typeof setTimeout> | null = null;
  private listing: Subscription | null = null;
  private readonly wanted$ = new Subject<DecorView>();

  constructor() {
    super();
    this.load();
    const drawing = this.wanted$
      .pipe(
        switchMap((decorView) =>
          timer(PREVIEW_MS).pipe(
            switchMap(() => this.api.decorsPreview({ slug: this.ctx.slug(), decorView })),
            catchError(() => of(null)),
            switchMap((blob) => (blob ? asDataUrl(blob) : of(null))),
          ),
        ),
      )
      .subscribe((url) => {
        this.preview.set(url);
        this.drawing.set(false);
      });
    inject(DestroyRef).onDestroy(() => {
      drawing.unsubscribe();
      this.stopPolling();
    });
  }

  override unsaved(): boolean {
    return this.dirty();
  }

  protected open(d: DecorOut): void {
    if (d.id === this.openId()) return;
    if (this.dirty()) this.ask('decors.leave_confirm', () => this.show(d));
    else this.show(d);
  }

  protected add(): void {
    const name = this.newName().trim();
    if (!name) return;
    this.run(
      this.api.decorsCreate({ slug: this.ctx.slug(), decorIn: { name } }),
      (d) => {
        this.newName.set('');
        this.put(d);
        this.show(d);
      },
      false,
    );
  }

  protected save(): void {
    this.saveThen(() => undefined);
  }

  /** The text and the view on screen are what is drawn. */
  protected generate(): void {
    const start = (id: number): void =>
      this.run(this.api.decorsGenerate({ slug: this.ctx.slug(), decorId: id }), (d) => {
        // The result takes the place of the viewpoint.
        this.viewOpen.set(false);
        this.put(d);
      }, false);
    if (this.dirty()) this.saveThen(start);
    else start(this.openId()!);
  }

  protected validate(): void {
    const image = this.shown();
    if (!image) return;
    this.run(
      this.api.decorsValidate({ slug: this.ctx.slug(), decorId: this.openId()!, imageId: image.id }),
      (d) => this.put(d),
      false,
    );
  }

  /** For good: the server deletes the file too. */
  protected removeVersion(): void {
    const image = this.shown();
    const decorId = this.openId();
    if (!image || decorId === null) return;
    this.ask(image.current ? 'decors.version_delete_used_confirm' : 'decors.version_delete_confirm', () =>
      this.run(
        this.api.decorsImageDelete({ slug: this.ctx.slug(), decorId, imageId: image.id }),
        (d) => {
          this.imageId.set(null);
          this.put(d);
        },
        false,
      ),
    );
  }

  /** An empty text, to write a new one; nothing is saved. */
  protected clean(): void {
    this.prompt.set('');
  }

  protected copy(): void {
    navigator.clipboard?.writeText(this.prompt()).then(
      () => this.copied.set(true),
      () => this.errorKey.set('cards.image_prompt_copy_failed'),
    );
  }
  protected readonly copied = signal(false);

  protected remove(): void {
    const id = this.openId()!;
    this.ask('decors.delete_confirm', () =>
      this.run(
        this.api.decorsDelete({ slug: this.ctx.slug(), decorId: id }),
        () => {
          this.decors.update((all) => all?.filter((d) => d.id !== id) ?? null);
          this.openId.set(null);
        },
        false,
      ),
    );
  }

  protected setView(view: DecorView): void {
    this.view.set(view);
    this.draw(view);
  }

  protected toggleView(): void {
    this.viewOpen.update((v) => !v);
    const view = this.view();
    if (this.viewOpen() && view) this.draw(view);
  }

  private draw(view: DecorView): void {
    this.drawing.set(true);
    this.wanted$.next(view);
  }

  protected uploadBase(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.type && !TYPES.includes(file.type)) {
      this.errorKey.set('decors.base_format');
      return;
    }
    if (file.size > MAX_BYTES) {
      this.errorKey.set('errors.image_too_large');
      return;
    }
    this.run(
      this.api.decorsBaseUpload({ slug: this.ctx.slug(), decorId: this.openId()!, image: file }),
      (d) => {
        this.marks.set(d.landmarks);
        this.put(d);
      },
      false,
    );
  }

  /** Without Gemini: the picture itself becomes a version, to validate. */
  protected useBase(): void {
    const start = (id: number): void =>
      this.run(
        this.api.decorsBaseUse({ slug: this.ctx.slug(), decorId: id }),
        (d) => {
          this.imageId.set(d.images[0]?.id ?? null);
          this.put(d);
        },
        false,
      );
    if (this.dirty()) this.saveThen(start);
    else start(this.openId()!);
  }

  private marksDirty(d: DecorOut): boolean {
    return !!d.base_url && JSON.stringify(this.marks()) !== JSON.stringify(d.landmarks);
  }

  protected removeBase(): void {
    const decorId = this.openId()!;
    this.ask('decors.base_remove_confirm', () => this.run(this.api.decorsBaseDelete({ slug: this.ctx.slug(), decorId }), () => this.load(), false));
  }

  private saveThen(done: (id: number) => void): void {
    const view = this.view();
    const patchedDecorPatch = { ...this.renamed(this.decor()!, this.name().trim(), this.lang), prompt: this.prompt(), ...(view ? { view } : {}), ...(this.marksDirty(this.decor()!) ? { landmarks: this.marks() } : {}) };
    this.run(
      this.api.decorsUpdate({ slug: this.ctx.slug(), decorId: this.openId()!, patchedDecorPatch }),
      (d) => {
        this.put(d);
        done(d.id);
      },
      false,
    );
  }

  private show(d: DecorOut): void {
    this.openId.set(d.id);
    this.imageId.set(null);
    this.lang = this.ctx.uiLang();
    this.name.set(this.nameOf(d));
    this.prompt.set(d.prompt);
    this.view.set(d.view);
    this.marks.set(d.landmarks);
    this.viewOpen.set(false);
    this.copied.set(false);
    this.errorKey.set(null);
    this.preview.set(null);
  }

  private put(d: DecorOut): void {
    this.decors.update((all) => (all?.some((o) => o.id === d.id) ? all.map((o) => (o.id === d.id ? d : o)) : [...(all ?? []), d]));
    this.poll();
  }

  private load(): void {
    this.stopPolling();
    this.listing = this.api.decorsList({ slug: this.ctx.slug() }).subscribe({
      next: (decors) => {
        const waited = new Set(this.decor()?.images.filter((i) => i.state === 'running').map((i) => i.id));
        this.decors.set(decors);
        const finished = this.versions().find((i) => waited.has(i.id));
        if (finished) this.imageId.set(finished.id);
        this.poll();
      },
      error: () => {
        if (this.decors()) this.poll();
        else this.errorKey.set('errors.network');
      },
    });
  }

  private poll(): void {
    this.stopPolling();
    const running = this.decors()?.some((d) => d.images.some((i) => i.state === 'running'));
    if (running) this.timer = setTimeout(() => this.load(), POLL_MS);
  }

  private stopPolling(): void {
    this.listing?.unsubscribe();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
