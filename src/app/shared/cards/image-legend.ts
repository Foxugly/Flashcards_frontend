import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ImagePlace } from '../../api';

type Translate = (key: string) => string;

/** « But : à droite, à mi-hauteur », one line for each row. */
export function legendLines(places: ImagePlace[], translate: Translate): string[] {
  return places.map(
    (p) => `${p.name}${p.count > 1 ? ` × ${p.count}` : ''} : ${translate(`legend.${p.side}`)}, ${translate(`legend.${p.height}`)}`,
  );
}

/** Where the objects of a decor are in its picture, computed by the server from the camera. */
@Component({
  selector: 'app-image-legend',
  standalone: true,
  imports: [TranslocoPipe],
  template: `
    @if (places().length) {
      <div class="image-legend">
        <strong>{{ 'legend.title' | transloco }}</strong>
        <ul>
          @for (p of places(); track $index) {
            <li>{{ p.name }}@if (p.count > 1) { × {{ p.count }} } : <b>{{ 'legend.' + p.side | transloco }}</b>, {{ 'legend.' + p.height | transloco }}</li>
          }
        </ul>
      </div>
    }
    <small class="meta-hint image-legend__rule">{{ 'legend.rule' | transloco }}</small>
  `,
  styles: `
    :host { display: grid; gap: .25rem; }
    .image-legend { font-size: .9rem; }
    ul { list-style: none; display: flex; flex-wrap: wrap; gap: .15rem 1.25rem; margin: .15rem 0 0; padding: 0; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageLegendComponent {
  readonly places = input<ImagePlace[]>([]);
}
