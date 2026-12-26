import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { Terrain } from '../../api';
import { cornersPath, drawnParts, gaze, modelOf, sidePath, unitOf } from './terrain';

/** A terrain seen from above, inside an SVG in metres. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector -- inside an <svg>
  selector: 'g[appTerrain]',
  standalone: true,
  template: `
    @let t = appTerrain();
    <svg:rect class="tr-ground" [attr.x]="t.hall.low[0]" [attr.y]="t.hall.low[1]" [attr.width]="t.hall.high[0] - t.hall.low[0]" [attr.height]="t.hall.high[1] - t.hall.low[1]" [attr.fill]="t.ground.color" />
    @if (t.pool; as p) {
      <svg:path class="tr-pool" [attr.d]="path(p.corners)" />
    }
    <svg:rect [class.tr-water]="t.pool" class="tr-field" [attr.width]="t.size[0]" [attr.height]="t.size[1]" [attr.stroke-width]="unit() * 0.1" />
    @for (z of t.zones; track $index) {
      <svg:path class="tr-zone" [attr.d]="path(z.corners)" [attr.fill]="z.color" />
    }
    @for (s of parts(); track $index) {
      <svg:path class="tr-line" [class.tr-line--forbidden]="s.forbidden" [attr.d]="s.d" [attr.stroke]="s.stroke" [attr.stroke-width]="s.width" [attr.stroke-dasharray]="s.dashes" />
    }
    @for (o of objects(); track $index) {
      @for (p of o.parts; track $index) {
        <svg:polygon class="tr-object" [attr.points]="p.points" [attr.fill]="p.fill" [attr.fill-opacity]="p.opacity" [attr.stroke-width]="unit() * 0.12" />
      }
      @if (o.gaze) { <svg:polygon class="tr-gaze" [attr.points]="o.gaze" /> }
    }
  `,
  styles: `
    .tr-pool { fill: #7fd0e0; }
    .tr-field { fill: none; stroke: #4a4a4a; stroke-dasharray: .5 .4; opacity: .55; }
    .tr-water { fill: #4fb9d0; opacity: 1; stroke: none; }
    .tr-line { fill: none; }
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
      .flatMap((l) => l.segments.map((s) => ({ forbidden: l.forbidden, d: sidePath(s), dashes: l.gap && !l.forbidden ? `${l.dash} ${l.gap}` : null, stroke: s.color, width: Math.max(l.width, 0.4 * this.unit()) }))),
  );
  protected readonly objects = computed(() => {
    const land = this.appTerrain();
    return land.objects.map((o) => ({ parts: drawnParts(modelOf(land, o), o), gaze: gaze(modelOf(land, o), o, this.unit()) }));
  });
  protected readonly path = cornersPath;
}
