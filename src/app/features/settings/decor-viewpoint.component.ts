import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';

import { DecorView, Terrain } from '../../api';
import { Handle, clamp, heightAt, heightPosition, mirrored, moved, presetsOf, sameView, sight } from './decor-viewpoint';
import { limitsOf, unitOf, viewBox } from './terrain';
import { TerrainDrawingComponent } from './terrain-drawing.component';

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-0.5, 0],
  ArrowRight: [0.5, 0],
  ArrowUp: [0, -0.5],
  ArrowDown: [0, 0.5],
};

/**
 * Chooses a camera without its numbers: a plan of the pool where the camera and the
 * point it looks at are dragged, ready-made views, and three sliders for the rest.
 */
@Component({
  selector: 'app-decor-viewpoint',
  standalone: true,
  imports: [TranslocoPipe, ButtonModule, TerrainDrawingComponent],
  templateUrl: './decor-viewpoint.component.html',
  styleUrl: './decor-viewpoint.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecorViewpointComponent {
  readonly view = input.required<DecorView>();
  readonly terrain = input.required<Terrain>();
  /** The saved view, to come back to. */
  readonly saved = input<DecorView | null>(null);
  readonly preview = input<string | null>(null);
  /** The preview is behind the view on screen. */
  readonly drawing = input(false);
  readonly viewChange = output<DecorView>();

  protected readonly limits = computed(() => limitsOf(this.terrain()));
  protected readonly presets = computed(() => presetsOf(this.terrain(), this.limits()));
  protected readonly box = computed(() => viewBox(this.terrain()));
  /** Handles as big on screen in a small hall as in a large one. */
  protected readonly unit = computed(() => unitOf(this.terrain()));
  protected readonly dragged = signal<Handle | null>(null);
  protected readonly cone = computed(() => sight(this.view()));
  protected readonly height = computed(() => heightPosition(this.view().z, this.limits()));
  protected readonly changed = computed(() => !!this.saved() && !sameView(this.view(), this.saved()));
  private readonly plan = viewChild.required<ElementRef<SVGSVGElement>>('plan');

  protected same(view: DecorView): boolean {
    return sameView(view, this.view());
  }

  protected emit(view: DecorView): void {
    if (!sameView(view, this.view())) this.viewChange.emit(view);
  }

  protected mirror(): void {
    this.emit(mirrored(this.view(), this.terrain().size[0]));
  }

  protected setHeight(position: string): void {
    this.emit({ ...this.view(), z: heightAt(Number(position), this.limits()) });
  }

  protected set(key: 'target_z' | 'zoom', value: string): void {
    this.emit({ ...this.view(), [key]: clamp(key, Number(value), this.limits()) });
  }

  /** On a handle: drags it. Elsewhere on the plan: looks there. */
  protected grab(event: PointerEvent, handle: Handle): void {
    event.stopPropagation();
    // A finger on the background scrolls the page: only the handles are dragged.
    const background = event.currentTarget === this.plan().nativeElement;
    if (event.button !== 0 || (background && event.pointerType === 'touch')) return;
    this.plan().nativeElement.setPointerCapture?.(event.pointerId);
    this.dragged.set(handle);
    this.drag(event);
  }

  protected drag(event: PointerEvent): void {
    const handle = this.dragged();
    const matrix = this.plan().nativeElement.getScreenCTM?.();
    if (!handle || !matrix) return;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    this.emit(moved(this.view(), handle, Math.round(at.x * 10) / 10, Math.round(at.y * 10) / 10, this.limits()));
  }

  protected nudge(event: KeyboardEvent, handle: Handle): void {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const v = this.view();
    const [x, y] = handle === 'camera' ? [v.x, v.y] : [v.target_x, v.target_y];
    this.emit(moved(v, handle, x + step[0], y + step[1], this.limits()));
  }
}
