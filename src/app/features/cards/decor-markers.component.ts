import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ColorPickerModule } from '@openng/optimus-ui/colorpicker';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { TabsModule } from '@openng/optimus-ui/tabs';

import { DecorView, Marker, MarkerElement, MarkerLevel, MarkerShape, Terrain } from '../../api';
import { OwnNamePipe } from '../../shared/i18n/own-name';
import { History } from '../settings/history';
import { HEIGHT, Land, SIZE, TEXT_MAX, added, colorOf, dragged, isFlat, isSplit, outside, project, sameMarkers, sizeOf, trail } from './decor-markers';
import { MarkersPlanComponent } from './markers-plan.component';
import { levelOf, paths, shapeOf } from './shapes';

const CLIPBOARD = 'flashcards.markers';
const LIST_HIDDEN = 'flashcards.markers.list-hidden';
/** Units of the drawing over the picture. */
const WIDTH = 1600;
const DISC = 20;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-0.01, 0],
  ArrowRight: [0.01, 0],
  ArrowUp: [0, -0.01],
  ArrowDown: [0, 0.01],
};

interface Figure {
  marker: Marker;
  x: number;
  y: number;
  /** Its height, and the paths of its shape with that as unit. */
  scale: number;
  parts: string[];
  /** The outline's width, in the same unit. */
  stroke: number;
  top: number;
  labelX: number;
  labelY: number;
}

/**
 * Places people and objects on the decor: each marker is a letter dragged on the
 * picture, at the size of a person there, and a line that says what it stands for.
 */
@Component({
  selector: 'app-decor-markers',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, ColorPickerModule, InputTextModule, MarkersPlanComponent, OwnNamePipe, TabsModule],
  templateUrl: './decor-markers.component.html',
  styleUrl: './decor-markers.component.scss',
  host: { '(document:keydown)': 'shortcut($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecorMarkersComponent {
  readonly url = input.required<string>();
  readonly view = input.required<DecorView>();
  readonly markers = input.required<Marker[]>();
  /** What the collection offers to place. */
  readonly elements = input<MarkerElement[]>([]);
  readonly shapes = input<MarkerShape[]>([]);
  readonly levels = input<MarkerLevel[]>([]);
  /** The terrain the picture shows. */
  readonly terrain = input.required<Terrain>();
  /** The card they are on: nothing is undone across two cards. */
  readonly card = input<string | null>(null);
  readonly markersChange = output<Marker[]>();

  protected readonly history = new History<Marker[]>([]);
  /** The markers the history is about: others come from elsewhere (loaded, cancelled). */
  private known: Marker[] = [];
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly height = HEIGHT;
  protected readonly sizes = SIZE;
  protected readonly textMax = TEXT_MAX;
  protected readonly width = WIDTH;
  protected readonly disc = DISC;
  /** Width / height: `field.SIZE` until the picture is there. */
  protected readonly aspect = signal(2752 / 1536);
  protected readonly selected = signal<string | null>(null);
  protected readonly land = computed<Land>(() => ({ terrain: this.terrain(), shapes: this.shapes(), levels: this.levels() }));
  protected readonly split = computed(() => isSplit(this.view(), this.terrain()));
  protected readonly flat = computed(() => isFlat(this.view()));
  protected readonly listOpen = signal(!readHidden());
  /** Hidden: only the marker in hand, and those that would stop the image. */
  protected readonly listed = computed(() =>
    this.markers().filter((m) => this.listOpen() || m.ref === this.selected() || !m.text.trim() || this.isOutside(m)),
  );
  /** Seen from above: the same markers, at their true distances. */
  protected readonly above = signal(false);
  protected readonly canPaste = signal(readClipboard() !== null);
  /** Far to near, the letters never on top of each other (like the server's picture). */
  protected readonly figures = computed<Figure[]>(() => {
    const height = WIDTH / this.aspect();
    const figures = this.markers()
      .filter((m) => !outside(this.view(), this.aspect(), m, this.land()))
      .map((marker) => {
        const s = project(this.view(), this.aspect(), marker, this.land());
        const metre = s.metre * WIDTH;
        const y = s.y * height;
        const size = this.sizeOf(marker);
        const shape = shapeOf(this.shapes(), marker.kind);
        // Seen from above, a level like the water hides what is below it.
        const floor = this.split() || !levelOf(this.levels(), shape).hides ? undefined : -Math.max(marker.z, 0) / size;
        const parts = paths(shape.parts, floor);
        return { marker, x: s.x * WIDTH, y, scale: metre * size, parts, stroke: 0.03 / size, depth: s.depth, top: y - size * metre, labelX: 0, labelY: 0 };
      });
    const taken: Figure[] = [];
    for (const f of [...figures].sort((a, b) => a.top - b.top)) {
      f.labelX = Math.min(Math.max(f.x, DISC), WIDTH - DISC);
      f.labelY = Math.max(f.top - 1.2 * DISC, DISC);
      while (taken.some((t) => Math.abs(t.labelX - f.labelX) < 2 * DISC && Math.abs(t.labelY - f.labelY) < 2 * DISC)) {
        if (f.labelY > 3 * DISC) f.labelY -= 2 * DISC;
        else f.labelX += 2 * DISC;
      }
      taken.push(f);
    }
    return figures.sort((a, b) => b.depth - a.depth);
  });
  /** The way of what was sent or bounced; its figure too where it hit. */
  protected readonly trails = computed(() =>
    this.markers().flatMap((m) => {
      if (!this.canBounce(m) || this.isOutside(m)) return [];
      const sender = this.markers().find((o) => o.ref === m.comes_from && o.ref !== m.ref) ?? null;
      const way = trail(this.view(), this.aspect(), m, sender, (o) => this.sizeOf(o), this.land(), WIDTH);
      if (!way) return [];
      const size = this.sizeOf(m);
      const shown = way.burst ? paths(shapeOf(this.shapes(), m.kind).parts) : [];
      return [{ ref: m.ref, ...way, shown, color: this.colorOf(m), stroke: 0.03 / size, place: `translate(${way.at.x} ${way.at.y}) scale(${way.at.metre * size})` }];
    }),
  );
  private readonly board = viewChild.required<ElementRef<SVGSVGElement>>('board');
  private grabbed: { marker: Marker; x: number; y: number } | null = null;

  constructor() {
    effect(() => {
      this.card();
      untracked(() => this.forget());
    });
    effect(() => {
      const markers = this.markers();
      if (!sameMarkers(markers, this.known)) untracked(() => this.forget());
    });
  }

  private forget(): void {
    this.known = this.markers();
    this.history.clear(this.known);
  }

  /** Changes in a row with the same `field` are undone together. */
  private emit(markers: Marker[], field = ''): void {
    this.history.record(markers, field);
    this.known = markers;
    this.markersChange.emit(markers);
  }

  protected step(way: 'undo' | 'redo'): void {
    this.grabbed = null;
    const markers = this.history[way]();
    if (!markers) return;
    this.known = markers;
    this.markersChange.emit(markers);
  }

  /** Ctrl+Z, Ctrl+Y: while this is on screen, and never in place of those of a text being typed. */
  protected shortcut(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if (!(event.ctrlKey || event.metaKey) || event.altKey || (key !== 'z' && key !== 'y') || this.host.closest('[hidden]')) return;
    const typed = (event.target as Element | null)?.closest?.('textarea, select, [contenteditable], [role="dialog"], input:not([type="range"])');
    if (typed) return;
    event.preventDefault();
    this.step(key === 'y' || event.shiftKey ? 'redo' : 'undo');
  }

  protected loaded(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img.naturalWidth && img.naturalHeight) this.aspect.set(img.naturalWidth / img.naturalHeight);
  }

  protected isOutside(m: Marker): boolean {
    const [x, y, z] = m.bounce ?? [m.x, m.y, m.z];
    return outside(this.view(), this.aspect(), m, this.land()) || outside(this.view(), this.aspect(), { ...m, x, y, z }, this.land());
  }

  protected sizeOf(m: Marker): number {
    return sizeOf(m, this.shapes());
  }

  protected colorOf(m: Marker): string {
    return colorOf(m, this.elements());
  }

  /** A slider that stays precise: up to 3 m, or twice the usual height of a tall shape. */
  protected sizeMax(m: Marker): number {
    return Math.min(SIZE[1], Math.max(3, 2 * shapeOf(this.shapes(), m.kind).size, this.sizeOf(m)));
  }

  protected add(element: MarkerElement): void {
    const marker = added(this.view(), this.aspect(), this.markers(), element, this.land());
    if (!marker) return;
    this.emit([...this.markers(), marker]);
    this.selected.set(marker.ref);
  }

  protected change(ref: string, over: Partial<Marker>): void {
    this.emit(this.markers().map((m) => (m.ref === ref ? { ...m, ...over } : m)), `${ref} ${Object.keys(over).join()}`);
  }

  /** Another shape starts at its usual size. */
  protected setKind(ref: string, kind: string): void {
    this.change(ref, { kind, size: shapeOf(this.shapes(), kind).size });
  }

  /** What the server brings back to its true size: small, seen from above the water. */
  protected canBounce(m: Marker): boolean {
    return !this.flat() && !this.split() && this.sizeOf(m) < 1 && levelOf(this.levels(), shapeOf(this.shapes(), m.kind)).hides;
  }

  /** It hit something where it is now: dragged away, an arrow shows where it goes. */
  protected toggleBounce(m: Marker): void {
    this.history.seal();
    this.change(m.ref, { bounce: m.bounce ? undefined : [m.x, m.y, m.z] });
    this.history.seal();
  }

  protected remove(ref: string): void {
    const others = this.markers().filter((m) => m.ref !== ref);
    this.emit(others.map((m) => (m.comes_from === ref ? { ...m, comes_from: undefined } : m)));
  }

  /** Back into the picture (another decor, another viewpoint). */
  protected bringBack(m: Marker): void {
    const others = this.markers().filter((o) => o.ref !== m.ref);
    const spot = added(this.view(), this.aspect(), others, { kind: m.kind, size: this.sizeOf(m), text: m.text }, this.land());
    if (spot) this.change(m.ref, { x: spot.x, y: spot.y, z: 0, bounce: undefined });
  }

  protected toggleList(): void {
    const open = !this.listOpen();
    this.listOpen.set(open);
    if (!open) this.selected.set(null);
    try {
      localStorage.setItem(LIST_HIDDEN, open ? '0' : '1');
    } catch {
      /* storage unavailable: remembered until the page is left */
    }
  }

  protected copy(): void {
    try {
      localStorage.setItem(CLIPBOARD, JSON.stringify(this.markers()));
      this.canPaste.set(true);
    } catch {
      /* storage unavailable: nothing to paste later */
    }
  }

  protected paste(): void {
    const markers = readClipboard();
    if (!markers) return;
    // From another collection: a shape it does not have becomes its first one.
    const known = this.shapes();
    this.emit(markers.map((m) => (known.length && !known.some((s) => s.key === m.kind) ? { ...m, kind: known[0].key } : m)));
  }

  protected grab(event: PointerEvent, marker: Marker): void {
    if (event.button !== 0) return;
    this.selected.set(marker.ref);
    this.history.seal();
    this.board().nativeElement.setPointerCapture?.(event.pointerId);
    this.grabbed = { marker, x: event.clientX, y: event.clientY };
  }

  protected drag(event: PointerEvent): void {
    const from = this.grabbed;
    const box = this.board().nativeElement.getBoundingClientRect();
    if (!from || !box.width || !box.height) return;
    this.move(from.marker, (event.clientX - from.x) / box.width, (event.clientY - from.y) / box.height);
  }

  protected release(): void {
    if (this.grabbed) this.history.seal();
    this.grabbed = null;
  }

  protected key(event: KeyboardEvent, marker: Marker): void {
    if (event.key === 'Delete') {
      this.remove(marker.ref);
      return;
    }
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    this.move(marker, step[0], step[1]);
  }

  /** A marker always stays in the picture. */
  private move(marker: Marker, dx: number, dy: number): void {
    const next = dragged(this.view(), this.aspect(), marker, dx, dy, this.land());
    if (!this.isOutside(next)) this.change(marker.ref, { x: next.x, y: next.y });
  }
}

function readHidden(): boolean {
  try {
    return localStorage.getItem(LIST_HIDDEN) === '1';
  } catch {
    return false;
  }
}

function readClipboard(): Marker[] | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CLIPBOARD) ?? 'null');
    return Array.isArray(value) && value.length ? (value as Marker[]) : null;
  } catch {
    return null;
  }
}
