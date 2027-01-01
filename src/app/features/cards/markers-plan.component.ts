import { ChangeDetectionStrategy, Component, ElementRef, computed, input, linkedSignal, output, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { DecorView, Marker, MarkerElement, Terrain } from '../../api';
import { TerrainDrawingComponent } from '../settings/terrain-drawing.component';
import { Land, colorOf, framed, outside, turnOf } from './decor-markers';

/** Metres of ground around the pool. */
const MARGIN = 3.5;
/** Units of a marker, like those of the picture. */
const DISC = 20;
const STEP = 0.25;
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };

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
  imports: [TranslocoPipe, TerrainDrawingComponent],
  template: `
    <svg class="mp-plan" [attr.viewBox]="box()" role="group" [attr.aria-label]="'markers.top_view' | transloco"
      (pointermove)="drag($event)" (pointerup)="grabbed = null" (pointercancel)="grabbed = null">
      <g #ground [attr.transform]="'rotate(' + turn() + ')'">
        <g [appTerrain]="land().terrain"></g>
        <path class="mp-unseen" [attr.d]="unseen()" />
        @for (m of drawn(); track m.ref) {
          <g class="mp-marker" [class.is-selected]="m.ref === selected()" [class.is-outside]="m.outside" [attr.data-ref]="m.ref" tabindex="0" role="button" [attr.aria-label]="m.ref + ' ' + m.text"
            [attr.transform]="'translate(' + m.x + ' ' + m.y + ') rotate(' + -turn() + ') scale(' + scale() + ')'"
            (pointerdown)="grab($event, m)" (focus)="picked.emit(m.ref)" (keydown)="key($event, m)">
            <circle class="mp-ring" r="27" /><circle class="mp-disc" [attr.r]="disc" [style.fill]="m.fill" /><text dy=".35em">{{ m.ref }}</text>
          </g>
        }
      </g>
    </svg>
  `,
  styles: `
    :host { display: block; }
    /* The drawing keeps its colours in dark mode, like the picture. */
    .mp-plan { display: block; width: 100%; max-height: 70vh; border-radius: .5rem; background: #d9cfbd; user-select: none; }
    .mp-unseen { fill: #1b1a30; fill-opacity: .38; fill-rule: evenodd; pointer-events: none; }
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
  protected grabbed: { ref: string; dx: number; dy: number } | null = null;
  private readonly ground = viewChild.required<ElementRef<SVGGElement>>('ground');

  protected grab(event: PointerEvent, m: Marker): void {
    if (event.button !== 0) return;
    this.picked.emit(m.ref);
    const at = this.metres(event);
    if (!at) return;
    // On the plan, not on the marker: that one is moved in the page when it is picked.
    this.ground().nativeElement.ownerSVGElement?.setPointerCapture?.(event.pointerId);
    this.grabbed = { ref: m.ref, dx: m.x - at.x, dy: m.y - at.y };
  }

  protected drag(event: PointerEvent): void {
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
