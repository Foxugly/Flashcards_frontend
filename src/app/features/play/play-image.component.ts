import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DialogModule } from '@openng/optimus-ui/dialog';

/** The illustration of a card; a tap shows it as large as the screen. */
@Component({
  selector: 'app-play-image',
  standalone: true,
  imports: [TranslocoPipe, DialogModule],
  template: `
    <button type="button" [attr.aria-label]="'play.zoom' | transloco" (click)="zoomed.set(true)"><img [src]="src()" alt="" loading="lazy" /></button>
    <p-dialog [visible]="zoomed()" (visibleChange)="zoomed.set($event)" [modal]="true" [dismissableMask]="true" [draggable]="false" [header]="code()" [style]="{ width: 'min(90rem, 100vw)', maxHeight: '100dvh' }" appendTo="body">
      @if (zoomed()) { <img class="play-zoomed" [src]="src()" alt="" /> }
    </p-dialog>
  `,
  styles: `
    :host { display: block; }
    button { display: block; width: 100%; padding: 0; border: 0; border-radius: .5rem; background: none; cursor: zoom-in; }
    button:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 2px; }
    button img { display: block; width: 100%; max-height: 45vh; object-fit: contain; border-radius: .5rem; background: var(--p-content-hover-background); }
    .play-zoomed { display: block; width: 100%; max-height: 80dvh; object-fit: contain; }
    /* An upright phone: taller than the screen is wide, moved with the finger. */
    @media (orientation: portrait) and (max-width: 640px) {
      .play-zoomed { width: auto; max-width: none; height: 45dvh; max-height: none; }
    }
    :host(.small) button img { aspect-ratio: 16 / 9; object-fit: cover; border-radius: .35rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayImageComponent {
  readonly src = input.required<string>();
  readonly code = input('');
  protected readonly zoomed = signal(false);
}
