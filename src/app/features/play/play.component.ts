import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';

import { PlayOverview, PlayService, PlayStart } from '../../api';
import { AuthService } from '../../core/auth/auth.service';
import { LanguageService } from '../../core/i18n/language.service';
import { apiErrorKey } from '../../shared/cards/api-errors';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { pickLang } from '../../shared/i18n/pick-lang';
import { PlayResultComponent, Turn, percent } from './play-result.component';
import { PlayCardToolsComponent, PlayEditComponent } from './play-card-tools.component';
import { PlayImageComponent } from './play-image.component';
import { CurrentGame, LocalGame, currentGame, forgetCurrent, localGames, localMarks, rememberCurrent, rememberGame, rememberMarks, rememberPlayed } from './play-memory';

const SIZES = [10, 20, null] as const;

/** `/:slug/play`: choose a game, play it, see the score. Open to guests. */
@Component({
  selector: 'app-play',
  standalone: true,
  imports: [DatePipe, NgTemplateOutlet, RouterLink, TranslocoPipe, ButtonModule, MessageModule, SkeletonModule, EmptyStateComponent, PlayResultComponent, PlayCardToolsComponent, PlayEditComponent, PlayImageComponent],
  templateUrl: './play.component.html',
  styleUrl: './play.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayComponent {
  private readonly api = inject(PlayService);
  private readonly lang = inject(LanguageService);
  private readonly auth = inject(AuthService);
  protected readonly signedIn = this.auth.isAuthenticated;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly slug = input.required<string>();

  protected readonly sizes = SIZES;
  protected readonly state = signal<'loading' | 'ready' | 'account' | 'closed' | 'error'>('loading');
  protected readonly info = signal<PlayOverview | null>(null);
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  // --- the choice --------------------------------------------------------------
  protected readonly categories = signal<ReadonlySet<number>>(new Set());
  protected readonly levels = signal<ReadonlySet<number>>(new Set());
  protected readonly size = signal<number | null>(10);
  protected readonly drafts = signal(false);
  protected readonly local = signal<LocalGame[]>([]);

  protected readonly categoryOptions = computed(() => {
    const used = new Set(this.groups().map((g) => g.category));
    return (this.info()?.categories ?? []).filter((c) => used.has(c.id));
  });
  protected readonly levelOptions = computed(() => [...new Set(this.groups().map((g) => g.level))].sort((a, b) => a - b));
  /** The groups that hold a card this player may get. */
  private readonly groups = computed(() =>
    (this.info()?.groups ?? [])
      .map((g) => ({ ...g, count: g.count + (this.drafts() ? g.drafts : 0) }))
      .filter((g) => g.count > 0),
  );
  protected readonly draftCount = computed(() => (this.info()?.groups ?? []).reduce((n, g) => n + g.drafts, 0));
  protected readonly available = computed(() =>
    this.groups()
      .filter((g) => !this.categories().size || (g.category !== null && this.categories().has(g.category)))
      .filter((g) => !this.levels().size || this.levels().has(g.level))
      .reduce((n, g) => n + g.count, 0),
  );
  protected readonly history = computed<LocalGame[]>(() =>
    this.signedIn() ? (this.info()?.games ?? []).map((g) => ({ total: g.answered, right: g.right, created_at: g.created_at })) : this.local(),
  );

  /** A game left before its end, to go on with. */
  protected readonly saved = signal<CurrentGame | null>(null);

  /** Codes of the questions to see again. */
  protected readonly marks = signal<ReadonlySet<string>>(new Set());
  protected readonly markError = signal<string | null>(null);

  // --- the game ----------------------------------------------------------------
  private readonly gameId = signal<number | null>(null);
  /** This game may hold unpublished cards: not scored. */
  private readonly withDrafts = signal(false);
  protected readonly turns = signal<Turn[]>([]);
  protected readonly index = signal(0);
  protected readonly turn = computed<Turn | null>(() => this.turns()[this.index()] ?? null);
  protected readonly over = computed(() => this.turns().length > 0 && this.index() >= this.turns().length);
  protected readonly answered = computed(() => this.turns().filter((t) => t.verdict));
  protected readonly right = computed(() => this.answered().filter((t) => t.verdict!.correct).length);
  protected readonly mistakes = computed(() => this.answered().filter((t) => !t.verdict!.correct));
  /** The ticked answers, not validated yet. */
  protected readonly picked = signal<ReadonlySet<number>>(new Set());
  protected readonly percent = percent;
  private readonly verdictBox = viewChild<ElementRef<HTMLElement>>('verdict');
  private readonly nextButton = viewChild('next', { read: ElementRef<HTMLElement> });

  constructor() {
    effect(() => {
      this.slug();
      untracked(() => {
        this.turns.set([]);
        this.load();
      });
    });
    // After an answer, Enter goes on and the verdict is on the screen of a phone.
    effect(() => {
      const button = this.nextButton()?.nativeElement.querySelector('button') as HTMLButtonElement | null | undefined;
      button?.focus({ preventScroll: true });
      this.verdictBox()?.nativeElement.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    });
  }

  protected load(): void {
    const slug = this.slug();
    this.state.set('loading');
    this.api.playOverview({ slug }).subscribe({
      next: (info) => {
        if (slug !== this.slug()) return;
        this.info.set(info);
        // The team tries a deck that is not published yet.
        if (info.can_preview && !info.groups.some((g) => g.count)) this.drafts.set(true);
        const saved = currentGame(slug, this.player());
        this.saved.set(saved && (!saved.drafts || info.can_preview) ? saved : null);
        this.local.set(localGames(slug));
        this.marks.set(new Set(this.signedIn() ? info.marked : localMarks(slug)));
        this.state.set('ready');
        rememberPlayed({ slug, name: info.name });
      },
      error: (err: unknown) => {
        const status = err instanceof HttpErrorResponse ? err.status : 0;
        this.state.set(err instanceof HttpErrorResponse && err.error?.code === 'play_account_required' ? 'account' : status === 404 ? 'closed' : 'error');
      },
    });
  }

  protected text(map: Record<string, string> | null | undefined): string {
    return pickLang(map, this.lang.activeLang(), this.info()?.languages[0] ?? 'fr');
  }

  protected categoryName(id: number | null): string {
    return this.text(this.info()?.categories.find((c) => c.id === id)?.name);
  }

  protected toggle(which: 'categories' | 'levels', value: number): void {
    const next = new Set(this[which]());
    if (!next.delete(value)) next.add(value);
    this[which].set(next);
  }

  protected toggleDrafts(): void {
    this.drafts.update((on) => !on);
    this.categories.set(new Set());
    this.levels.set(new Set());
  }

  protected start(): void {
    this.deal({
      categories: [...this.categories()],
      levels: [...this.levels()],
      count: this.size(),
      drafts: this.drafts(),
    });
  }

  protected replayMistakes(): void {
    this.deal({ codes: this.mistakes().map((t) => t.card.code), drafts: this.withDrafts() });
  }

  protected playMarked(): void {
    this.deal({ codes: [...this.marks()], drafts: !!this.info()?.can_preview });
  }

  /** Shown at once; put back if the server refuses. */
  protected toggleMark(code: string): void {
    const on = !this.marks().has(code);
    this.setMark(code, on);
    this.markError.set(null);
    if (!this.signedIn()) return rememberMarks(this.slug(), [...this.marks()]);
    const request = { slug: this.slug(), code };
    (on ? this.api.playMark(request) : this.api.playUnmark(request)).subscribe({
      error: (err: unknown) => {
        this.setMark(code, !on);
        this.markError.set(apiErrorKey(err));
      },
    });
  }

  private setMark(code: string, on: boolean): void {
    const next = new Set(this.marks());
    if (on) next.add(code);
    else next.delete(code);
    this.marks.set(next);
  }

  private deal(playStart: PlayStart): void {
    this.busy.set(true);
    this.errorKey.set(null);
    this.api.playStart({ slug: this.slug(), playStart }).subscribe({
      next: (deal) => {
        this.busy.set(false);
        this.gameId.set(deal.id);
        this.withDrafts.set(!!playStart.drafts);
        this.index.set(0);
        this.turns.set(deal.cards.map((card) => ({ card, chosen: [], verdict: null })));
        this.picked.set(new Set());
        this.keep();
        this.toTop();
      },
      error: (err: unknown) => this.fail(err),
    });
  }

  /** Step 1: tick one or several answers. */
  protected pick(answer: number): void {
    if (this.turn()?.verdict || this.busy()) return;
    const next = new Set(this.picked());
    if (!next.delete(answer)) next.add(answer);
    this.picked.set(next);
  }

  /** Step 2: send them. */
  protected validate(): void {
    const turn = this.turn();
    const answers = [...this.picked()];
    if (!turn || turn.verdict || this.busy() || !answers.length) return;
    const at = this.index();
    this.busy.set(true);
    this.errorKey.set(null);
    this.api.playAnswer({ slug: this.slug(), playReply: { code: turn.card.code, answers, game: this.gameId() } }).subscribe({
      next: (verdict) => {
        this.busy.set(false);
        this.turns.update((all) => all.map((t, i) => (i === at ? { ...t, chosen: answers, verdict } : t)));
        this.keep();
      },
      error: (err: unknown) => this.fail(err),
    });
  }

  /** The next card, also past one that could not be answered (withdrawn meanwhile). */
  protected goOn(): void {
    this.picked.set(new Set());
    this.errorKey.set(null);
    this.markError.set(null);
    this.index.update((i) => i + 1);
    this.toTop();
    if (this.over()) this.finish();
    else this.keep();
  }

  /** Ends now; what was answered counts. */
  protected stop(): void {
    if (!this.answered().length) return this.back();
    this.errorKey.set(null);
    this.index.set(this.turns().length);
    this.toTop();
    this.finish();
  }

  /** Back to the choice, with the last scores. */
  protected back(): void {
    forgetCurrent(this.slug());
    this.turns.set([]);
    this.errorKey.set(null);
    this.load();
  }

  /** What an answer turned out to be, once validated. */
  protected outcome(turn: Turn, id: number): 'yours_right' | 'missed' | 'yours' | null {
    if (!turn.verdict) return null;
    const mine = turn.chosen.includes(id);
    if (turn.verdict.right.includes(id)) return mine ? 'yours_right' : 'missed';
    return mine ? 'yours' : null;
  }

  /** Right, partly right (some of the right answers and nothing wrong), or wrong. */
  protected verdictKey(turn: Turn): string {
    if (turn.verdict!.correct) return 'cards.preview_right';
    return turn.chosen.every((id) => turn.verdict!.right.includes(id)) ? 'play.partly' : 'cards.preview_wrong';
  }

  protected stars(level: number): number[] {
    return Array.from({ length: level }, (_, i) => i);
  }

  protected key(i: number): string {
    return String.fromCharCode(65 + i);
  }

  protected here(): string {
    return `/${this.slug()}/play`;
  }

  protected resume(): void {
    const saved = this.saved();
    if (!saved) return;
    this.gameId.set(saved.game);
    this.withDrafts.set(saved.drafts);
    this.index.set(saved.index);
    this.picked.set(new Set());
    this.errorKey.set(null);
    this.turns.set(saved.turns);
    this.toTop();
  }

  protected dropSaved(): void {
    forgetCurrent(this.slug());
    this.saved.set(null);
  }

  private player(): number | null {
    return this.auth.user()?.id ?? null;
  }

  private keep(): void {
    rememberCurrent(this.slug(), { user: this.player(), game: this.gameId(), drafts: this.withDrafts(), turns: this.turns(), index: this.index() });
  }

  private finish(): void {
    forgetCurrent(this.slug());
    const total = this.answered().length;
    if (total && !this.signedIn() && !this.withDrafts()) {
      rememberGame(this.slug(), { total, right: this.right(), created_at: new Date().toISOString() });
    }
  }

  private fail(err: unknown): void {
    this.busy.set(false);
    this.errorKey.set(apiErrorKey(err));
  }

  private toTop(): void {
    this.host.nativeElement.scrollIntoView?.({ block: 'start' });
  }
}
