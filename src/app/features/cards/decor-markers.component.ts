import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';

import { DecorView, KindEnum, Marker, MarkerElement } from '../../api';
import { HEIGHT, KINDS, SIZE, SIZES, TEXT_MAX, added, dragged, isSplit, outside, project, sizeOf } from './decor-markers';

const CLIPBOARD = 'flashcards.markers';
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
  /** One metre of the usual figure of its kind. */
  scale: number;
  /** From its foot down to the water, in the same metres. */
  raised: number;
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
  imports: [FormsModule, TranslocoPipe, ButtonModule, InputTextModule],
  templateUrl: './decor-markers.component.html',
  styleUrl: './decor-markers.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecorMarkersComponent {
  readonly url = input.required<string>();
  readonly view = input.required<DecorView>();
  readonly markers = input.required<Marker[]>();
  /** What the collection offers to place. */
  readonly elements = input<MarkerElement[]>([]);
  readonly markersChange = output<Marker[]>();

  protected readonly kinds = KINDS;
  protected readonly height = HEIGHT;
  protected readonly sizes = SIZE;
  protected readonly sizeOf = sizeOf;
  protected readonly textMax = TEXT_MAX;
  protected readonly width = WIDTH;
  protected readonly disc = DISC;
  protected readonly object = KindEnum.Object;
  /** Width / height: `field.SIZE` until the picture is there. */
  protected readonly aspect = signal(2752 / 1536);
  protected readonly selected = signal<string | null>(null);
  protected readonly split = computed(() => isSplit(this.view()));
  protected readonly canPaste = signal(readClipboard() !== null);
  /** Far to near, the letters never on top of each other (like the server's picture). */
  protected readonly figures = computed<Figure[]>(() => {
    const height = WIDTH / this.aspect();
    const figures = this.markers()
      .filter((m) => !outside(this.view(), this.aspect(), m))
      .map((marker) => {
        const s = project(this.view(), this.aspect(), marker);
        const metre = s.metre * WIDTH;
        const y = s.y * height;
        const enlarged = sizeOf(marker) / SIZES[marker.kind];
        const raised = Math.max(marker.z, 0) / enlarged;
        return { marker, x: s.x * WIDTH, y, scale: metre * enlarged, raised, depth: s.depth, top: y - sizeOf(marker) * metre, labelX: 0, labelY: 0 };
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
  private readonly board = viewChild.required<ElementRef<SVGSVGElement>>('board');
  private grabbed: { marker: Marker; x: number; y: number } | null = null;

  protected loaded(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img.naturalWidth && img.naturalHeight) this.aspect.set(img.naturalWidth / img.naturalHeight);
  }

  protected isOutside(m: Marker): boolean {
    return outside(this.view(), this.aspect(), m);
  }

  protected add(element: MarkerElement): void {
    const marker = added(this.view(), this.aspect(), this.markers(), element);
    if (!marker) return;
    this.markersChange.emit([...this.markers(), marker]);
    this.selected.set(marker.ref);
  }

  protected change(ref: string, over: Partial<Marker>): void {
    this.markersChange.emit(this.markers().map((m) => (m.ref === ref ? { ...m, ...over } : m)));
  }

  /** Another shape starts at its usual size. */
  protected setKind(ref: string, kind: KindEnum): void {
    this.change(ref, { kind, size: SIZES[kind] });
  }

  protected remove(ref: string): void {
    this.markersChange.emit(this.markers().filter((m) => m.ref !== ref));
  }

  /** Back into the picture (another decor, another viewpoint). */
  protected bringBack(m: Marker): void {
    const others = this.markers().filter((o) => o.ref !== m.ref);
    const spot = added(this.view(), this.aspect(), others, { kind: m.kind, size: sizeOf(m), text: m.text });
    if (spot) this.change(m.ref, { x: spot.x, y: spot.y, z: 0 });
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
    if (markers) this.markersChange.emit(markers);
  }

  protected grab(event: PointerEvent, marker: Marker): void {
    if (event.button !== 0) return;
    this.selected.set(marker.ref);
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
    const next = dragged(this.view(), this.aspect(), marker, dx, dy);
    if (!this.isOutside(next)) this.change(marker.ref, { x: next.x, y: next.y });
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
