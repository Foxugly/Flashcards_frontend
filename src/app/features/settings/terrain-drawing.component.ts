import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Terrain } from '../../api';
import { PALETTE, gaze, outline, unitOf } from './terrain';

/** A terrain seen from above, inside an SVG in metres. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector -- inside an <svg>
  selector: 'g[appTerrain]',
  standalone: true,
  template: `
    @let t = appTerrain();
    <svg:rect class="tr-ground" [attr.x]="t.hall.low[0]" [attr.y]="t.hall.low[1]" [attr.width]="t.hall.high[0] - t.hall.low[0]" [attr.height]="t.hall.high[1] - t.hall.low[1]" [attr.fill]="t.ground.color" />
    @if (t.pool; as p) {
      <svg:rect class="tr-pool" [attr.x]="p.low[0]" [attr.y]="p.low[1]" [attr.width]="p.high[0] - p.low[0]" [attr.height]="p.high[1] - p.low[1]" />
    }
    <svg:rect [class.tr-water]="t.pool" class="tr-field" [attr.width]="t.size[0]" [attr.height]="t.size[1]" [attr.stroke-width]="unit() * 0.1" />
    @for (z of t.zones; track $index) {
      <svg:rect class="tr-zone" [attr.x]="z.low[0]" [attr.y]="z.low[1]" [attr.width]="z.high[0] - z.low[0]" [attr.height]="z.high[1] - z.low[1]" [attr.fill]="z.color" />
    }
    @for (s of parts(); track $index) {
      <svg:line class="tr-line" [class.tr-line--forbidden]="s.forbidden" [attr.x1]="s.start[0]" [attr.y1]="s.start[1]" [attr.x2]="s.end[0]" [attr.y2]="s.end[1]" [attr.stroke]="s.stroke" [attr.stroke-width]="s.width" />
    }
    @for (o of objects(); track $index) {
      <svg:polygon class="tr-object" [attr.points]="o.points" [attr.fill]="o.color" [attr.stroke-width]="unit() * 0.12" />
      @if (o.gaze) { <svg:polygon class="tr-gaze" [attr.points]="o.gaze" /> }
    }
  `,
  styles: `
    .tr-pool { fill: #7fd0e0; }
    .tr-field { fill: none; stroke: #4a4a4a; stroke-dasharray: .5 .4; opacity: .55; }
    .tr-water { fill: #4fb9d0; opacity: 1; stroke: none; }
    .tr-line--forbidden { opacity: .45; stroke-dasharray: .3 .3; }
    .tr-object { stroke: #333; stroke-linejoin: round; }
    .tr-gaze { fill: #333; opacity: .7; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TerrainDrawingComponent {
  readonly appTerrain = input.required<Terrain>();
  /** Also what must not be there. */
  readonly forbidden = input(false);

  protected readonly unit = computed(() => unitOf(this.appTerrain()));
  protected readonly parts = computed(() =>
    this.appTerrain()
      .lines.filter((l) => !l.forbidden || this.forbidden())
      .flatMap((l) => l.segments.map((s) => ({ ...s, forbidden: l.forbidden, stroke: PALETTE[s.color], width: Math.max(l.width, 0.4 * this.unit()) }))),
  );
  protected readonly objects = computed(() => this.appTerrain().objects.map((o) => ({ points: outline(o), color: o.color, gaze: gaze(o, this.unit()) })));
}
