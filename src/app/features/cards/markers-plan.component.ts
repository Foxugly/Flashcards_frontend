import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';

import { DecorView, Marker, MarkerElement, Terrain } from '../../api';
import { TerrainDrawingComponent } from '../settings/terrain-drawing.component';
import { Land, colorOf, framed, outside, turnOf } from './decor-markers';

/** Metres of ground around the pool. */
const MARGIN = 3.5;
/** Units of a marker, like those of the picture. */
const DISC = 20;
const STEP = 0.25;
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };

type Place = readonly [number, number];
/** An end of the ruler: on a marker, it follows it. */
type End = string | Place;

/** A measured line on the plan, and where its label goes. */
interface Measure {
  from: Place;
  to: Place;
  label: Place;
  metres: number;
}

interface Bounds {
  low: [number, number];
  high: [number, number];
}

/**
 * The markers of a decor seen from above, at their true distances. They are kept in
 * metres: moved here, they have moved in the picture. The plan is turned so that the
 * camera is at the bottom: left and right are those of the picture.
 */
@Component({
  selector: 'app-markers-plan',
  standalone: true,
  imports: [TranslocoPipe, ButtonModule, TerrainDrawingComponent],
  template: `
    <div class="mp-tools">
      <p-button class="mp-ruler" icon="pi pi-arrows-h" severity="secondary" [outlined]="!measuring()" size="small" [label]="'markers.ruler' | transloco" [attr.aria-pressed]="measuring()" (onClick)="measuring.set(!measuring())" />
      @if (ruler(); as r) {
        <strong class="mp-measured" role="status">{{ rulerName() }}{{ said(r.metres) }}</strong>
        <p-button class="mp-ruler-clear" icon="pi pi-times" severity="secondary" [text]="true" size="small" [label]="'markers.ruler_clear' | transloco" (onClick)="ends.set(null)" />
      }
      @if (measuring()) {
        @if (!ruler()) { <small class="meta-hint">{{ 'markers.ruler_hint' | transloco }}</small> }
      } @else if (edges(); as e) {
        <small class="meta-hint mp-edges">{{ 'markers.edges' | transloco: { ref: selected(), end: said(e[0].metres), side: said(e[1].metres) } }}</small>
      } @else {
        <small class="meta-hint">{{ 'markers.edges_hint' | transloco }}</small>
      }
    </div>
    <svg class="mp-plan" [class.mp-plan--measuring]="measuring()" [attr.viewBox]="box()" role="group" [attr.aria-label]="'markers.top_view' | transloco"
      (pointerdown)="measure($event)" (pointermove)="drag($event)" (pointerup)="release()" (pointercancel)="release()">
      <g #ground [attr.transform]="'rotate(' + turn() + ')'">
        <g [appTerrain]="land().terrain"></g>
        <path class="mp-unseen" [attr.d]="unseen()" />
        @if (!measuring()) {
          @for (e of edges(); track $index) {
            <line class="mp-edge" [attr.x1]="e.from[0]" [attr.y1]="e.from[1]" [attr.x2]="e.to[0]" [attr.y2]="e.to[1]" [attr.stroke-width]="3 * scale()" [attr.stroke-dasharray]="9 * scale() + ' ' + 6 * scale()" />
          }
        }
        @if (ruler(); as r) {
          <line class="mp-rule" [attr.x1]="r.from[0]" [attr.y1]="r.from[1]" [attr.x2]="r.to[0]" [attr.y2]="r.to[1]" [attr.stroke-width]="5 * scale()" />
        }
        @for (m of drawn(); track m.ref) {
          <g class="mp-marker" [class.is-selected]="m.ref === selected()" [class.is-outside]="m.outside" [attr.data-ref]="m.ref" tabindex="0" role="button" [attr.aria-label]="m.ref + ' ' + m.text"
            [attr.transform]="'translate(' + m.x + ' ' + m.y + ') rotate(' + -turn() + ') scale(' + scale() + ')'"
            (pointerdown)="grab($event, m)" (focus)="picked.emit(m.ref)" (keydown)="key($event, m)">
            <circle class="mp-ring" r="27" /><circle class="mp-disc" [attr.r]="disc" [style.fill]="m.fill" /><text dy=".35em">{{ m.ref }}</text>
          </g>
        }
        <!-- The numbers last: no marker may hide one. -->
        @for (n of labels(); track $index) {
          <g class="mp-number" [class.mp-number--rule]="n.rule" [attr.transform]="'translate(' + n.at[0] + ' ' + n.at[1] + ') rotate(' + -turn() + ') scale(' + scale() + ')'"><text dy=".35em">{{ n.text }}</text></g>
        }
      </g>
    </svg>
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; }
    .mp-tools { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; min-height: 2.25rem; }
    /* The drawing keeps its colours in dark mode, like the picture. */
    .mp-plan { display: block; width: 100%; max-height: 70vh; border-radius: .5rem; background: #d9cfbd; user-select: none; }
    .mp-unseen { fill: #1b1a30; fill-opacity: .38; fill-rule: evenodd; pointer-events: none; }
    .mp-plan--measuring { touch-action: none; }
    .mp-plan--measuring, .mp-plan--measuring .mp-marker { cursor: crosshair; }
    .mp-edge { stroke: #1b1a30; pointer-events: none; }
    .mp-rule { stroke: #c81e5b; stroke-linecap: round; pointer-events: none; }
    .mp-number { pointer-events: none; }
    .mp-number text { font: 700 20px sans-serif; text-anchor: middle; fill: #1b1a30; stroke: #fff; stroke-width: 6; stroke-linejoin: round; paint-order: stroke; }
    .mp-number--rule text { fill: #c81e5b; }
    .mp-marker { cursor: grab; outline: none; touch-action: none; }
    .mp-marker:active { cursor: grabbing; }
    .mp-ring { fill: transparent; }
    .mp-disc { stroke: #400030; stroke-width: 2.5; }
    .mp-marker text { font: 700 24px sans-serif; text-anchor: middle; fill: #400030; stroke: #fff; stroke-width: 5; stroke-linejoin: round; paint-order: stroke; pointer-events: none; }
    .is-selected .mp-ring { fill: #ffe066; stroke: #400030; stroke-width: 2; }
    .is-outside .mp-disc { stroke: #ff7a1a; stroke-width: 5; stroke-dasharray: 7 5; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarkersPlanComponent {
  readonly view = input.required<DecorView>();
  /** The picture's width / height. */
  readonly aspect = input.required<number>();
  readonly land = input.required<Land>();
  readonly markers = input.required<Marker[]>();
  readonly elements = input<MarkerElement[]>([]);
  readonly selected = input<string | null>(null);

  readonly picked = output<string>();
  readonly moved = output<{ ref: string; x: number; y: number }>();
  readonly removed = output<string>();
  /** The marker is let go: what comes next is another move. */
  readonly released = output<void>();

  private readonly i18n = inject(TranslocoService);

  protected readonly disc = DISC;
  protected readonly turn = computed(() => turnOf(this.view()));
  /** Around the pool and every marker; it only grows, or the plan would slide under a marker being dragged. */
  private readonly bounds = linkedSignal<{ terrain: Terrain; markers: Marker[] }, Bounds>({
    source: () => ({ terrain: this.land().terrain, markers: this.markers() }),
    computation: ({ terrain, markers }, previous) => {
      const { low, high } = terrain.hall;
      const points = [[0, 0], terrain.size, ...(terrain.pool?.corners.map((c) => c.at) ?? [])];
      const around = previous?.source.terrain === terrain ? [previous.value.low, previous.value.high] : [];
      const at = (i: 0 | 1, best: (...n: number[]) => number, margin: number): number =>
        best(...points.map((p) => p[i] + margin), ...markers.map((m) => [m.x, m.y][i] + margin / MARGIN), ...around.map((p) => p[i]));
      return {
        low: [Math.max(low[0], at(0, Math.min, -MARGIN)), Math.max(low[1], at(1, Math.min, -MARGIN))],
        high: [Math.min(high[0], at(0, Math.max, MARGIN)), Math.min(high[1], at(1, Math.max, MARGIN))],
      };
    },
  });
  /** The bounds once turned: left, top, width, height. */
  private readonly frame = computed(() => {
    const { low, high } = this.bounds();
    const corners = [low, high].map(([x, y]) => this.turned(x, y, this.turn()));
    const [xs, ys] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
    return [Math.min(...xs), Math.min(...ys), Math.abs(xs[1] - xs[0]), Math.abs(ys[1] - ys[0])];
  });
  protected readonly box = computed(() => this.frame().join(' '));
  /** Letters as big on screen for a small terrain as for a large one. */
  protected readonly scale = computed(() => Math.max(this.frame()[2] / 70, this.frame()[3] / 40) / DISC);
  /** Everything but what the picture shows. */
  protected readonly unseen = computed(() => {
    const { low, high } = this.land().terrain.hall;
    const seen = framed(this.view(), this.aspect(), this.land().terrain);
    const hole = seen.length > 2 ? `M${seen.map((p) => p.join(' ')).join('L')}Z` : '';
    return `M${low[0]} ${low[1]}H${high[0]}V${high[1]}H${low[0]}Z${hole}`;
  });
  /** The one in hand last: nothing hides it. */
  protected readonly drawn = computed(() =>
    this.markers()
      .map((m) => ({ ...m, fill: colorOf(m, this.elements()), outside: outside(this.view(), this.aspect(), m, this.land()) }))
      .sort((a, b) => Number(a.ref === this.selected()) - Number(b.ref === this.selected())),
  );
  /** From the marker in hand to the nearest end and the nearest side of the field. */
  protected readonly edges = computed<Measure[] | null>(() => {
    const m = this.markers().find((one) => one.ref === this.selected());
    if (!m) return null;
    const [long, wide] = this.land().terrain.size;
    return [this.measured([m.x, m.y], [m.x < long / 2 ? 0 : long, m.y]), this.measured([m.x, m.y], [m.x, m.y < wide / 2 ? 0 : wide])];
  });
  protected readonly measuring = signal(false);
  protected readonly ends = signal<readonly [End, End] | null>(null);
  protected readonly ruler = computed<Measure | null>(() => {
    const [from, to] = this.ends()?.map((end) => this.placeOf(end)) ?? [];
    const measured = from && to ? this.measured(from, to) : null;
    return measured && measured.metres >= 0.05 ? measured : null;
  });
  protected readonly rulerName = computed(() => {
    const [a, b] = this.ends() ?? [];
    return typeof a === 'string' && typeof b === 'string' ? `${a} – ${b} : ` : '';
  });
  protected readonly labels = computed(() => {
    const ruler = this.ruler();
    return [
      ...(this.measuring() ? [] : (this.edges() ?? [])).filter((e) => e.metres >= 0.05).map((e) => ({ at: e.label, text: this.said(e.metres), rule: false })),
      ...(ruler ? [{ at: ruler.label, text: this.said(ruler.metres), rule: true }] : []),
    ];
  });
  protected grabbed: { ref: string; dx: number; dy: number } | null = null;
  private ruling = false;
  private readonly ground = viewChild.required<ElementRef<SVGGElement>>('ground');

  protected grab(event: PointerEvent, m: Marker): void {
    if (event.button !== 0 || this.measuring()) return; // the ruler starts from it
    this.picked.emit(m.ref);
    const at = this.metres(event);
    if (!at) return;
    // On the plan, not on the marker: that one is moved in the page when it is picked.
    this.ground().nativeElement.ownerSVGElement?.setPointerCapture?.(event.pointerId);
    this.grabbed = { ref: m.ref, dx: m.x - at.x, dy: m.y - at.y };
  }

  /** Starts the ruler, from anywhere. */
  protected measure(event: PointerEvent): void {
    if (!this.measuring() || event.button !== 0) return;
    const end = this.endAt(event);
    if (!end) return;
    event.preventDefault();
    this.ground().nativeElement.ownerSVGElement?.setPointerCapture?.(event.pointerId);
    this.ruling = true;
    this.ends.set([end, end]);
  }

  protected release(): void {
    if (this.grabbed) this.released.emit();
    this.grabbed = null;
    this.ruling = false;
  }

  /** « 6,2 m », as the language writes it. */
  protected said(metres: number): string {
    return `${metres.toLocaleString(this.i18n.getActiveLang(), { maximumFractionDigits: 1 })} m`;
  }

  protected drag(event: PointerEvent): void {
    if (this.ruling) {
      const end = this.endAt(event);
      if (end) this.ends.update((ends) => ends && [ends[0], end]);
      return;
    }
    const from = this.grabbed;
    const at = from && this.metres(event);
    if (from && at) this.move(from.ref, at.x + from.dx, at.y + from.dy);
  }

  protected key(event: KeyboardEvent, m: Marker): void {
    if (event.key === 'Delete') {
      this.removed.emit(m.ref);
      return;
    }
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const [dx, dy] = this.turned(step[0], step[1], -this.turn());
    this.move(m.ref, m.x + dx, m.y + dy);
  }

  private move(ref: string, x: number, y: number): void {
    const { low, high } = this.bounds();
    const within = (n: number, i: 0 | 1): number => Math.round(Math.min(high[i], Math.max(low[i], n)) * 100) / 100;
    this.moved.emit({ ref, x: within(x, 0), y: within(y, 1) });
  }

  /** On a marker when the pointer is near one. */
  private endAt(event: PointerEvent): End | null {
    const at = this.metres(event);
    if (!at) return null;
    const far = (m: Marker): number => Math.hypot(m.x - at.x, m.y - at.y);
    const near = this.markers().filter((m) => far(m) < 1.3 * DISC * this.scale()).sort((a, b) => far(a) - far(b))[0];
    return near ? near.ref : [at.x, at.y];
  }

  private placeOf(end: End): Place | null {
    if (typeof end !== 'string') return end;
    const m = this.markers().find((one) => one.ref === end);
    return m ? [m.x, m.y] : null;
  }

  private measured(from: Place, to: Place): Measure {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const metres = Math.hypot(dx, dy);
    // Beside the line, and clear of the markers when it is short.
    const aside = (metres < 80 * this.scale() ? 36 : 16) * this.scale();
    const [nx, ny] = metres ? [-dy / metres, dx / metres] : [0, 0];
    return { from, to, metres, label: [from[0] + dx / 2 + nx * aside, from[1] + dy / 2 + ny * aside] };
  }

  /** Where the pointer is on the terrain. */
  private metres(event: PointerEvent): { x: number; y: number } | null {
    const matrix = this.ground().nativeElement.getScreenCTM?.();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
  }

  /** By quarter turns. */
  private turned(x: number, y: number, degrees: number): [number, number] {
    const [c, s] = [Math.round(Math.cos((degrees * Math.PI) / 180)), Math.round(Math.sin((degrees * Math.PI) / 180))];
    return [x * c - y * s, x * s + y * c];
  }
}
