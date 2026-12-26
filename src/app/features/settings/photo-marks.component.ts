import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { Subject, catchError, of, switchMap, timer } from 'rxjs';

import { CollectionsService, Landmarks, Marker, Place } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { apiErrorKey } from '../../shared/cards/api-errors';
import { Land, project } from '../cards/decor-markers';

/** The server's numbers (`apps/illustrations/photo.py`, `field.SIZE`). */
const SIDE = [0.2, 200] as const;
const ASPECT = 2752 / 1536;
const WIDTH = 1600;
const HEIGHT = WIDTH / ASPECT;
const PERSON = 1.8;
const ASK_MS = 200;
/** A rectangle on the ground as it is often seen: far left, far right, near right, near left. */
const START: Landmarks = { corners: [[0.35, 0.45], [0.65, 0.45], [0.8, 0.8], [0.2, 0.8]], size: [5, 5] };
const FLAT: Landmarks = { width: 10 };
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Measures the owner's picture: flat, so many metres wide, or by a rectangle on its ground. */
@Component({
  selector: 'app-photo-marks',
  standalone: true,
  imports: [TranslocoPipe, InputTextModule, MessageModule],
  template: `
    <div class="pm-modes" role="group" [attr.aria-label]="'photo.title' | transloco">
      <button type="button" class="pm-mode" data-mode="flat" [attr.aria-pressed]="mode() === 'flat'" (click)="setMode('flat')">{{ 'photo.flat' | transloco }}</button>
      <button type="button" class="pm-mode" data-mode="corners" [attr.aria-pressed]="mode() === 'corners'" (click)="setMode('corners')">{{ 'photo.corners' | transloco }}</button>
    </div>
    <div class="pm-stage">
      <img [src]="url()" alt="" draggable="false" />
      <svg #board [attr.viewBox]="'0 0 ' + width + ' ' + height" role="group" [attr.aria-label]="'photo.title' | transloco" (pointermove)="drag($event)" (pointerup)="held = null" (pointercancel)="held = null">
        @for (l of grid(); track $index) { <line class="pm-grid" [attr.x1]="l[0]" [attr.y1]="l[1]" [attr.x2]="l[2]" [attr.y2]="l[3]" /> }
        @if (person(); as p) {
          <g class="pm-person" [attr.transform]="'translate(' + p.x + ' ' + p.y + ') scale(' + p.scale + ')'">
            <circle cy="-.93" r=".07" /><path d="M-.12 -.84H.12L.15 -.45H.08V0H-.08V-.45H-.15Z" />
          </g>
        }
        @if (corners(); as all) {
          <polygon class="pm-area" [attr.points]="area()" />
          @for (c of all; track $index) {
            <g class="pm-corner" tabindex="0" role="button" [attr.aria-label]="('photo.corner' | transloco) + ' ' + ($index + 1)" [attr.transform]="'translate(' + c[0] * width + ' ' + c[1] * height + ')'"
              (pointerdown)="grab($event, $index)" (keydown)="nudge($event, $index)">
              <circle class="pm-touch" r="60" /><circle class="pm-dot" r="24" /><text dy=".35em">{{ $index + 1 }}</text>
            </g>
          }
        }
      </svg>
    </div>
    @if (errorKey(); as key) { <p-message class="pm-error" severity="warn" [text]="key | transloco" role="alert" /> }
    <div class="pm-sizes">
      @if (marks()?.size; as size) {
        <label>{{ 'photo.across' | transloco }}<input pInputText id="pm-across" type="number" [min]="side[0]" [max]="side[1]" step="0.1" [value]="size[0]" (change)="setSize(0, $any($event.target))" /></label>
        <label>{{ 'photo.away' | transloco }}<input pInputText id="pm-away" type="number" [min]="side[0]" [max]="side[1]" step="0.1" [value]="size[1]" (change)="setSize(1, $any($event.target))" /></label>
      } @else if (marks()?.width; as w) {
        <label>{{ 'photo.width' | transloco }}<input pInputText id="pm-width" type="number" [min]="side[0]" [max]="side[1]" step="0.1" [value]="w" (change)="setWidth($any($event.target))" /></label>
      }
    </div>
    <small class="meta-hint">{{ (mode() === 'corners' ? 'photo.corners_hint' : mode() === 'flat' ? 'photo.flat_hint' : 'photo.none_hint') | transloco }}</small>
  `,
  styles: `
    :host { display: grid; gap: .6rem; grid-template-columns: minmax(0, 1fr); max-width: 60rem; }
    .pm-modes { display: flex; flex-wrap: wrap; gap: .35rem; }
    .pm-mode { padding: .3rem .75rem; font: inherit; font-size: .85rem; color: inherit; background: transparent; border: 1px solid var(--p-content-border-color); border-radius: 1rem; cursor: pointer; }
    .pm-mode[aria-pressed='true'] { border-color: var(--accent); background: var(--accent); color: var(--accent-contrast); }
    .pm-mode:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .pm-stage { position: relative; aspect-ratio: 2752 / 1536; border-radius: .5rem; overflow: hidden; }
    /* The server keeps the same middle part. */
    .pm-stage img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .pm-stage svg { position: absolute; inset: 0; width: 100%; height: 100%; user-select: none; }
    .pm-area { fill: #ff2fd0; fill-opacity: .12; stroke: #ff2fd0; stroke-width: 5; pointer-events: none; }
    .pm-grid { stroke: #ff2fd0; stroke-width: 2.5; opacity: .75; pointer-events: none; }
    .pm-person { fill: #ff2fd0; stroke: #400030; stroke-width: .015; pointer-events: none; }
    .pm-corner { cursor: grab; outline: none; touch-action: none; }
    .pm-touch { fill: transparent; }
    .pm-corner:focus-visible .pm-touch { fill: #fff; fill-opacity: .5; }
    .pm-dot { fill: #fff; stroke: #400030; stroke-width: 4; }
    .pm-corner text { font-size: 30px; font-weight: 700; text-anchor: middle; fill: #400030; pointer-events: none; }
    .pm-sizes { display: flex; flex-wrap: wrap; gap: .75rem; }
    .pm-sizes label { display: grid; gap: .25rem; font-size: .9rem; }
    .pm-sizes input { width: 9rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PhotoMarksComponent {
  private readonly api = inject(CollectionsService);
  private readonly ctx = inject(CollectionContext);

  readonly url = input.required<string>();
  /** Null: never measured, nothing can be placed on it. */
  readonly marks = input.required<Landmarks | null>();
  readonly marksChange = output<Landmarks>();

  protected readonly side = SIDE;
  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly errorKey = signal<string | null>(null);
  private readonly place = signal<Place | null>(null);
  protected readonly mode = computed(() => (this.marks()?.corners ? 'corners' : this.marks() ? 'flat' : null));
  protected readonly corners = computed(() => this.marks()?.corners ?? null);
  protected readonly area = computed(() => (this.corners() ?? []).map(([u, v]) => `${u * WIDTH},${v * HEIGHT}`).join(' '));
  private readonly board = viewChild.required<ElementRef<SVGSVGElement>>('board');
  protected held: number | null = null;
  /** What each mode had: going from one to the other loses nothing. */
  private readonly kept: Record<'flat' | 'corners', Landmarks> = { flat: FLAT, corners: START };

  /** The rectangle in quarters, as the computed camera sees it: it must lie on the ground of the picture. */
  protected readonly grid = computed<number[][]>(() => {
    const size = this.marks()?.size;
    const place = this.place();
    if (!size || !place) return [];
    const [w, l] = size;
    const line = (a: readonly [number, number], b: readonly [number, number]): number[] => {
      const [p, q] = [this.spot(place, a), this.spot(place, b)];
      return [p.x, p.y, q.x, q.y];
    };
    return [0.25, 0.5, 0.75].flatMap((t) => [line([t * w, 0], [t * w, l]), line([0, t * l], [w, t * l])]);
  });

  /** Somebody in the middle, to see whether the sizes are right. */
  protected readonly person = computed(() => {
    const marks = this.marks();
    const place = this.place();
    if (!marks || !place) return null;
    const [x, y] = marks.size ? [marks.size[0] / 2, marks.size[1] / 2] : [marks.width! / 2, (marks.width! / ASPECT) * 0.7];
    const p = this.spot(place, [x, y]);
    return { x: p.x, y: p.y, scale: p.metre * PERSON };
  });

  constructor() {
    const wanted$ = new Subject<Landmarks>();
    effect(() => {
      const marks = this.marks();
      if (marks) wanted$.next(marks);
      else this.place.set(null);
    });
    const asking = wanted$
      .pipe(
        switchMap((landmarks) =>
          timer(ASK_MS).pipe(
            switchMap(() => this.api.decorsLandmarks({ slug: this.ctx.slug(), landmarks })),
            catchError((err: unknown) => of(apiErrorKey(err))),
          ),
        ),
      )
      .subscribe((got) => {
        this.errorKey.set(typeof got === 'string' ? got : null);
        this.place.set(typeof got === 'string' ? null : got);
      });
    inject(DestroyRef).onDestroy(() => asking.unsubscribe());
  }

  protected setMode(mode: 'flat' | 'corners'): void {
    const now = this.mode();
    if (now === mode) return;
    if (now) this.kept[now] = this.marks()!;
    this.emit(this.kept[mode]);
  }

  protected setWidth(field: HTMLInputElement): void {
    const width = metres(field, this.marks()?.width ?? 10);
    if (width !== null) this.emit({ width });
  }

  protected setSize(i: 0 | 1, field: HTMLInputElement): void {
    const { corners, size } = this.marks()!;
    const length = metres(field, size![i]);
    if (length !== null) this.emit({ corners, size: size!.map((n, k) => (k === i ? length : n)) });
  }

  protected grab(event: PointerEvent, i: number): void {
    if (event.button !== 0) return;
    this.board().nativeElement.setPointerCapture?.(event.pointerId);
    this.held = i;
  }

  protected drag(event: PointerEvent): void {
    const box = this.board().nativeElement.getBoundingClientRect();
    if (this.held === null || !box.width || !box.height) return;
    this.move(this.held, (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  }

  protected nudge(event: KeyboardEvent, i: number): void {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const [u, v] = this.corners()![i];
    this.move(i, u + step[0] * 0.003, v + step[1] * 0.003);
  }

  private move(i: number, u: number, v: number): void {
    const { corners, size } = this.marks()!;
    const at = [u, v].map((n) => Math.round(Math.min(1, Math.max(0, n)) * 1e4) / 1e4);
    this.emit({ corners: corners!.map((c, k) => (k === i ? at : c)), size });
  }

  private emit(marks: Landmarks): void {
    this.errorKey.set(null);
    this.place.set(null);
    this.marksChange.emit(marks);
  }

  private spot(place: Place, [x, y]: readonly [number, number]): { x: number; y: number; metre: number } {
    const land: Land = { terrain: place.terrain, shapes: [], levels: [] };
    const marker: Marker = { ref: 'A', kind: '', x, y, z: 0, text: '' };
    const s = project(place.view, ASPECT, marker, land);
    return { x: s.x * WIDTH, y: s.y * HEIGHT, metre: s.metre * WIDTH };
  }
}

/** Null, and the old value back in the field, when it is no length. */
function metres(field: HTMLInputElement, old: number): number | null {
  const n = Number(field.value);
  if (field.value !== '' && n >= SIDE[0] && n <= SIDE[1]) return Math.round(n * 100) / 100;
  field.value = String(old);
  return null;
}
