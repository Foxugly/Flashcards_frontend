import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, input, model, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';

import { PARTS_MAX, Point, Polygon, REACH, boxOf, oval, paths, rectangle, traced } from '../cards/shapes';

const TOOLS = [
  { key: 'select', icon: 'pi pi-arrows-alt' },
  { key: 'free', icon: 'pi pi-pencil' },
  { key: 'oval', icon: 'pi pi-circle' },
  { key: 'bar', icon: 'pi pi-stop' },
] as const;
type Tool = (typeof TOOLS)[number]['key'];

/** Width / height of the drawing board. */
const RATIO = 1.25;
/** Under this part of the board's height, it was a click and not a drawing. */
const TINY = 0.015;
const ARROWS: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/** Draws an outline: ovals, rectangles and hand-drawn parts, moved, resized and deleted. */
@Component({
  selector: 'app-shape-editor',
  standalone: true,
  imports: [TranslocoPipe, ButtonModule],
  template: `
    <div class="se-tools" role="toolbar" [attr.aria-label]="'shapes.tools' | transloco">
      @for (t of tools; track t.key) {
        <button type="button" class="se-tool" [attr.data-tool]="t.key" [class.is-active]="tool() === t.key" [attr.aria-pressed]="tool() === t.key" [disabled]="t.key !== 'select' && full()" (click)="pickTool(t.key)">
          <i [class]="t.icon" aria-hidden="true"></i> {{ 'shapes.tool_' + t.key | transloco }}
        </button>
      }
      <span class="se-space"></span>
      <p-button class="se-delete" icon="pi pi-trash" severity="danger" [text]="true" size="small" [ariaLabel]="'shapes.delete_part' | transloco" [disabled]="selected() === null" (onClick)="removeSelected()" />
      <p-button class="se-undo" icon="pi pi-undo" severity="secondary" [text]="true" size="small" [ariaLabel]="'shapes.undo' | transloco" [disabled]="!past().length" (onClick)="undo()" />
      <p-button class="se-out" icon="pi pi-search-minus" severity="secondary" [text]="true" size="small" [ariaLabel]="'shapes.zoom_out' | transloco" [disabled]="height() > 14" (onClick)="zoom.set(zoom() * 1.4)" />
      <p-button class="se-in" icon="pi pi-search-plus" severity="secondary" [text]="true" size="small" [ariaLabel]="'shapes.zoom_in' | transloco" [disabled]="height() < 1" (onClick)="zoom.set(zoom() / 1.4)" />
    </div>
    <svg #board class="se-board" tabindex="0" [class.is-drawing]="tool() !== 'select'" [attr.viewBox]="viewBox()" role="application" [attr.aria-label]="'shapes.board' | transloco"
      (pointerdown)="down($event)" (pointermove)="moved($event)" (pointerup)="up()" (pointercancel)="cancel()" (keydown)="key($event)">
      <rect class="se-under" [class.is-water]="!deck()" x="-50" y="0" width="100" height="50" />
      <line class="se-axis" x1="0" y1="-50" x2="0" y2="50" [attr.stroke-width]="line()" />
      <line class="se-ground" x1="-50" y1="0" x2="50" y2="0" [attr.stroke-width]="line() * 2" />
      @for (d of drawn(); track $index) {
        <path class="se-part" [class.is-selected]="selected() === $index" [attr.d]="d" [attr.stroke-width]="line() * 2" />
      }
      @if (draft(); as d) { <path class="se-draft" [attr.d]="d" [attr.stroke-width]="line() * 2" /> }
      @if (frame(); as f) {
        <rect class="se-frame" [attr.x]="f.left" [attr.y]="-f.high" [attr.width]="f.right - f.left" [attr.height]="f.high - f.low" [attr.stroke-width]="line()" />
        <circle class="se-handle" [attr.cx]="f.right" [attr.cy]="-f.low" [attr.r]="line() * 7" [attr.stroke-width]="line() * 1.5" />
      }
    </svg>
    <small class="meta-hint">{{ (deck() ? 'shapes.hint_deck' : 'shapes.hint_water') | transloco }}</small>
  `,
  styles: `
    :host { display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr); }
    .se-tools { display: flex; flex-wrap: wrap; gap: .35rem; align-items: center; }
    .se-space { flex: 1; }
    .se-tool { padding: .35rem .7rem; font: inherit; font-size: .85rem; color: inherit; background: transparent; border: 1px solid var(--p-content-border-color); border-radius: .4rem; cursor: pointer; }
    .se-tool.is-active { border-color: var(--p-primary-color); color: var(--p-primary-color); }
    .se-tool:disabled { opacity: .5; cursor: default; }
    .se-board { width: 100%; aspect-ratio: 1.25; background: #fff; border: 1px solid var(--p-content-border-color); border-radius: .5rem; touch-action: none; user-select: none; }
    .se-board.is-drawing { cursor: crosshair; }
    .se-under { fill: #efe7da; }
    .se-under.is-water { fill: #bfe6f5; }
    .se-axis { stroke: #c4ccd4; }
    .se-ground { stroke: #5b7486; }
    /* Same colours as the picture sent to Gemini. */
    .se-part { fill: #ff2fd0; stroke: #400030; cursor: move; }
    .is-drawing .se-part { cursor: inherit; }
    .se-part.is-selected { fill: #ff7fe2; }
    .se-draft { fill: rgb(255 47 208 / .45); stroke: #400030; }
    .se-frame { fill: none; stroke: #1769aa; pointer-events: none; }
    .se-handle { fill: #fff; stroke: #1769aa; cursor: nwse-resize; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShapeEditorComponent implements OnInit {
  readonly parts = model.required<Polygon[]>();
  /** Stands on the deck; otherwise in the water. */
  readonly deck = input(false);

  protected readonly tools = TOOLS;
  protected readonly tool = signal<Tool>('select');
  protected readonly selected = signal<number | null>(null);
  protected readonly past = signal<Polygon[][]>([]);
  protected readonly zoom = signal(1);
  private readonly stroke = signal<Polygon>([]);
  private readonly board = viewChild.required<ElementRef<SVGSVGElement>>('board');
  /** The board is measured once, not at each stroke: it must not move under the hand. */
  private readonly fitted = computed(() => fit(this.opened()));
  private readonly opened = signal<Polygon[]>([]);
  private grabbed: { from: Point; part: Polygon; resize: boolean; before: Polygon[] } | null = null;

  protected readonly full = computed(() => this.parts().length >= PARTS_MAX);
  protected readonly height = computed(() => this.fitted().height * this.zoom());
  protected readonly line = computed(() => this.height() / 400);
  protected readonly drawn = computed(() => this.parts().map((p) => paths([p])[0] ?? ''));
  protected readonly draft = computed(() => paths([this.drafted()])[0] ?? null);
  protected readonly frame = computed(() => {
    const i = this.selected();
    return i === null || !this.parts()[i] ? null : boxOf([this.parts()[i]]);
  });
  private readonly corner = computed(() => {
    const height = this.height();
    // Zooming keeps the part above the ground in sight.
    const middle = 0.5 + (this.fitted().middle - 0.5) * this.zoom();
    return { x: (-height * RATIO) / 2, y: -middle - height / 2 };
  });
  protected readonly viewBox = computed(() => `${this.corner().x} ${this.corner().y} ${this.height() * RATIO} ${this.height()}`);

  ngOnInit(): void {
    this.opened.set(this.parts());
    if (!this.parts().length) this.tool.set('free');
  }

  protected pickTool(tool: Tool): void {
    this.tool.set(tool);
    if (tool !== 'select') this.selected.set(null);
  }

  protected down(event: PointerEvent): void {
    if (event.button !== 0) return;
    const at = this.at(event);
    if (!at) return;
    this.board().nativeElement.setPointerCapture?.(event.pointerId);
    if (this.tool() !== 'select') {
      if (!this.full()) this.stroke.set([at]);
      return;
    }
    const target = event.target as Element;
    const resize = target.classList.contains('se-handle');
    if (!resize) {
      const index = [...this.board().nativeElement.querySelectorAll('.se-part')].indexOf(target);
      this.selected.set(index < 0 ? null : index);
    }
    const index = this.selected();
    if (index !== null) this.grabbed = { from: at, part: this.parts()[index], resize, before: this.parts() };
  }

  protected moved(event: PointerEvent): void {
    const at = this.at(event);
    if (!at) return;
    if (this.stroke().length) {
      const last = this.stroke()[this.stroke().length - 1];
      if (this.tool() !== 'free') this.stroke.set([this.stroke()[0], at]);
      else if (Math.hypot(at[0] - last[0], at[1] - last[1]) > this.height() * 0.004) this.stroke.set([...this.stroke(), at]);
      return;
    }
    const from = this.grabbed;
    const index = this.selected();
    if (!from || index === null) return;
    const [dx, dy] = [at[0] - from.from[0], at[1] - from.from[1]];
    this.replace(index, from.resize ? resized(from.part, dx, dy, this.height() * TINY) : shifted(from.part, dx, dy));
  }

  protected up(): void {
    const part = this.drafted();
    this.stroke.set([]);
    if (part.length > 2) {
      const box = boxOf([part]);
      const tiny = this.height() * TINY;
      if (box.right - box.left > tiny && box.high - box.low > tiny) {
        this.keep(this.parts());
        this.parts.set([...this.parts(), rounded(this.tool() === 'free' ? traced(part, this.height() * 0.003) : part)]);
        this.selected.set(this.parts().length - 1);
        this.tool.set('select');
      }
    }
    if (this.grabbed && this.grabbed.before !== this.parts()) this.keep(this.grabbed.before);
    this.grabbed = null;
  }

  /** The system took the pointer away: nothing was drawn or moved. */
  protected cancel(): void {
    this.stroke.set([]);
    if (this.grabbed) this.parts.set(this.grabbed.before);
    this.grabbed = null;
  }

  protected key(event: KeyboardEvent): void {
    const index = this.selected();
    if (event.key.toLowerCase() === 'z' && (event.ctrlKey || event.metaKey)) this.undo();
    else if (index !== null && (event.key === 'Delete' || event.key === 'Backspace')) this.removeSelected();
    else if (index !== null && ARROWS[event.key]) {
      const [dx, dy] = ARROWS[event.key];
      this.keep(this.parts());
      this.replace(index, shifted(this.parts()[index], (dx * this.height()) / 100, (dy * this.height()) / 100));
    } else return;
    event.preventDefault();
  }

  protected removeSelected(): void {
    const index = this.selected();
    if (index === null) return;
    this.keep(this.parts());
    this.parts.set(this.parts().filter((_, i) => i !== index));
    this.selected.set(null);
  }

  protected undo(): void {
    const past = this.past();
    if (!past.length) return;
    this.parts.set(past[past.length - 1]);
    this.past.set(past.slice(0, -1));
    this.selected.set(null);
  }

  private keep(before: Polygon[]): void {
    this.past.set([...this.past(), before].slice(-50));
  }

  private replace(index: number, part: Polygon): void {
    this.parts.set(this.parts().map((p, i) => (i === index ? rounded(part) : p)));
  }

  /** What the pointer is drawing. */
  private drafted(): Polygon {
    const line = this.stroke();
    if (this.tool() === 'free' || line.length < 2) return line;
    return (this.tool() === 'oval' ? oval : rectangle)(line[0], line[1]);
  }

  private at(event: PointerEvent): Point | null {
    const box = this.board().nativeElement.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const x = this.corner().x + ((event.clientX - box.left) / box.width) * this.height() * RATIO;
    const y = this.corner().y + ((event.clientY - box.top) / box.height) * this.height();
    return [x, -y];
  }
}

/** A board that holds the parts, or one height and a little water under it. */
function fit(parts: readonly Polygon[]): { height: number; middle: number } {
  const box = parts.length ? boxOf(parts) : { left: 0, right: 0, low: 0, high: 1 };
  const high = Math.max(box.high, 1) * 1.2;
  const low = Math.min(box.low * 1.1, -0.3);
  const wide = (2 * Math.max(-box.left, box.right) * 1.2) / RATIO;
  return { height: Math.max(high - low, wide), middle: (high + low) / 2 };
}

function shifted(part: Polygon, dx: number, dy: number): Polygon {
  return part.map(([x, y]) => [x + dx, y + dy]);
}

/** The handle is at the bottom right: the top left stays. */
function resized(part: Polygon, dx: number, dy: number, least: number): Polygon {
  const box = boxOf([part]);
  const [w, h] = [box.right - box.left, box.high - box.low];
  const [kx, ky] = [Math.max(w + dx, least) / w, Math.max(h - dy, least) / h];
  return part.map(([x, y]) => [box.left + (x - box.left) * kx, box.high - (box.high - y) * ky]);
}

function rounded(part: Polygon): Polygon {
  return part.map((p) => p.map((n) => Math.min(REACH, Math.max(-REACH, Math.round(n * 1000) / 1000))));
}
