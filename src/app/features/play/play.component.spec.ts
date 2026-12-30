import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ComponentFixture } from '@angular/core/testing';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { AuthService } from '../../core/auth/auth.service';
import { PlayComponent } from './play.component';
import { currentGame, localGames, localMarks, rememberCurrent } from './play-memory';

const BASE = `${API}/api/v1/play/wp/`;
const INFO = {
  slug: 'wp', name: { fr: 'Règlement WP' }, description: {}, languages: ['fr'], max_level: 3, access: 'public', can_preview: false,
  categories: [{ id: 1, name: { fr: 'Fautes' } }, { id: 2, name: { fr: 'Remises' } }, { id: 3, name: { fr: 'Vide' } }],
  groups: [{ category: 1, level: 1, count: 12, drafts: 0 }, { category: 2, level: 2, count: 3, drafts: 0 }], games: [], marked: [],
};
const card = (n: number) => ({
  code: `WP-00${n}`, category: 1, level: 1, image_url: null, title: { fr: `Question ${n}` }, content: {},
  answers: [{ id: n * 10 + 1, text: { fr: 'Oui' } }, { id: n * 10 + 2, text: { fr: 'Non' } }],
});
const verdict = (n: number, correct: boolean) => ({ correct, right: [n * 10 + 1], explanation: { fr: `Parce que ${n}.` } });

describe('PlayComponent', () => {
  let fixture: ComponentFixture<PlayComponent>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(() => localStorage.clear());

  function setup(info: Record<string, unknown> | null = {}, signedIn = false) {
    TestBed.configureTestingModule({ providers: featureTestProviders() });
    vi.spyOn(TestBed.inject(AuthService), 'isAuthenticated').mockReturnValue(signedIn);
    fixture = TestBed.createComponent(PlayComponent);
    fixture.componentRef.setInput('slug', 'wp');
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    el = fixture.nativeElement;
    if (info) flush(BASE, { ...INFO, ...info });
  }

  function flush(url: string, body: object, status = 200) {
    const req = http.expectOne(url);
    req.flush(body, { status, statusText: 'x' });
    fixture.detectChanges();
    return req.request.body;
  }

  const click = (selector: string, i = 0) => {
    (el.querySelectorAll(selector)[i] as HTMLElement).click();
    fixture.detectChanges();
  };
  const chip = (text: string) => [...el.querySelectorAll<HTMLButtonElement>('.play-chip')].find((b) => b.textContent!.includes(text));

  /** Tick these answers, then validate. */
  const answer = (...which: number[]) => {
    which.forEach((i) => click('.play-option', i));
    click('.play-validate button');
  };

  function play(...cards: number[]) {
    click('.play-start button');
    return flush(`${BASE}games/`, { id: null, cards: cards.map(card) });
  }

  it('offers only what has cards, and sends the choice', () => {
    setup();
    expect(chip('Vide')).toBeUndefined();
    expect(chip('Toutes')!.textContent).toContain('15');
    chip('Remises')!.click();
    fixture.detectChanges();
    expect(chip('Toutes')!.textContent).toContain('3'); // fewer than 10: only « all »
    expect(el.querySelectorAll('.play-size').length).toBe(1);
    expect(chip('Toutes')!.getAttribute('aria-pressed')).toBe('true');
    expect(play(1)).toEqual({ categories: [2], levels: [], count: 10, drafts: false });
  });

  it('plays: answer, explanation, score, mistakes to replay; a guest keeps the score here', () => {
    setup();
    play(1, 2);
    expect(el.textContent).toContain('Question 1');
    expect(el.querySelector('.play-next')).toBeNull();
    answer(1);
    expect(flush(`${BASE}answers/`, verdict(1, false))).toEqual({ code: 'WP-001', answers: [12], game: null });
    const options = [...el.querySelectorAll('.play-option')];
    expect(options[0].classList).toContain('is-right');
    expect(options[1].classList).toContain('is-wrong');
    expect(el.querySelector('.play-verdict')!.textContent).toContain('Parce que 1.');
    click('.play-option', 0); // the first answer counts
    expect(el.querySelector('.play-validate')).toBeNull();
    http.expectNone(`${BASE}answers/`);
    click('.play-next button');
    expect(el.textContent).toContain('Question 2');
    answer(0);
    flush(`${BASE}answers/`, verdict(2, true));
    click('.play-next button');
    expect(el.querySelector('.play-score')!.textContent).toContain('1 / 2');
    expect(el.querySelector('.play-review')!.textContent).toContain('Question 1');
    expect(el.querySelector('.play-review')!.textContent).not.toContain('Question 2');
    expect(el.querySelector('.play-good-ones')!.textContent).toContain('Question 2');
    expect(el.textContent).toContain('Pas mal');
    expect(localGames('wp').map((g) => [g.right, g.total])).toEqual([[1, 2]]);
    click('.play-mistakes button');
    expect(flush(`${BASE}games/`, { id: null, cards: [card(1)] })).toEqual({ codes: ['WP-001'], drafts: false });
    expect(el.textContent).toContain('1 / 1');
  });

  it('nothing is sent before « Valider »; an answer can be unticked', () => {
    setup();
    play(1);
    const validate = () => el.querySelector('.play-validate button') as HTMLButtonElement;
    expect(validate().disabled).toBe(true);
    click('.play-option', 0);
    click('.play-option', 1);
    click('.play-option', 0);
    http.expectNone(`${BASE}answers/`);
    expect([...el.querySelectorAll('.play-option')].map((o) => o.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    click('.play-validate button');
    expect(flush(`${BASE}answers/`, verdict(1, false)).answers).toEqual([12]);
  });

  it('several answers: a missing one is « incomplete » and shown', () => {
    setup();
    play(1, 2);
    answer(0);
    flush(`${BASE}answers/`, { correct: false, right: [11, 12], explanation: {} });
    expect(el.querySelector('.play-verdict')!.textContent).toContain('Incomplet');
    const options = [...el.querySelectorAll('.play-option')].map((o) => o.textContent!.trim().replace(/\s+/g, ' '));
    expect(options).toEqual(['OuiTa réponse, juste', 'NonIl fallait la cocher']);
    click('.play-next button');
    // Nothing stays ticked on the next question.
    expect((el.querySelector('.play-validate button') as HTMLButtonElement).disabled).toBe(true);
    answer(0, 1);
    expect(flush(`${BASE}answers/`, { correct: true, right: [21, 22], explanation: {} }).answers).toEqual([21, 22]);
  });

  it('the result shows the weakest category first', () => {
    setup();
    click('.play-start button');
    flush(`${BASE}games/`, { id: null, cards: [{ ...card(1), category: 1 }, { ...card(2), category: 2 }] });
    answer(0);
    flush(`${BASE}answers/`, verdict(1, true));
    click('.play-next button');
    answer(1);
    flush(`${BASE}answers/`, verdict(2, false));
    click('.play-next button');
    const rows = [...el.querySelectorAll('.by-category li')].map((r) => r.textContent!.trim().replace(/\s+/g, ' '));
    expect(rows).toEqual(['Remises0 / 1', 'Fautes1 / 1']);
  });

  it('an account sends its game and sees its own scores, nothing is kept here', () => {
    setup({ games: [{ id: 4, total: 10, answered: 8, right: 6, created_at: '2026-12-27T10:00:00Z' }] }, true);
    expect(el.querySelector('.play-history')!.textContent).toContain('6 / 8');
    expect(el.querySelector('.play-guest')).toBeNull();
    click('.play-start button');
    flush(`${BASE}games/`, { id: 9, cards: [card(1)] });
    answer(0);
    expect(flush(`${BASE}answers/`, verdict(1, true)).game).toBe(9);
    click('.play-next button');
    expect(localGames('wp')).toEqual([]);
  });

  it('« Terminer » counts what was answered; without answer, back to the choice', () => {
    setup();
    play(1, 2);
    answer(0);
    flush(`${BASE}answers/`, verdict(1, true));
    click('.play-stop button');
    expect(el.querySelector('.play-score')!.textContent).toContain('100 %');
    click('.play-again button');
    flush(BASE, INFO);
    play(1);
    click('.play-stop button');
    flush(BASE, INFO);
    expect(el.querySelector('.play-setup')).not.toBeNull();
    expect(localGames('wp').length).toBe(1);
  });

  it('a card that cannot be answered can be tried again or skipped', () => {
    setup();
    play(1, 2);
    answer(0);
    flush(`${BASE}answers/`, { code: 'not_found' }, 404);
    expect((el.querySelector('.play-option') as HTMLButtonElement).disabled).toBe(false);
    click('.play-skip button');
    expect(el.textContent).toContain('Question 2');
    expect(el.querySelector('p-message')).toBeNull();
  });

  it('asks to sign in, with the way back, when the owner wants accounts', () => {
    setup(null);
    flush(BASE, { code: 'play_account_required' }, 403);
    expect(el.querySelector('.play-account a')!.getAttribute('href')).toBe('/login?returnUrl=%2Fwp%2Fplay');
  });

  it('says that the game is closed', () => {
    setup(null);
    flush(BASE, { code: 'not_found' }, 404);
    expect(el.textContent).toContain("n'est pas ouvert");
  });

  it('the team starts with the drafts when nothing is published', () => {
    setup({ can_preview: true, groups: [{ category: 1, level: 1, count: 0, drafts: 87 }] }, true);
    expect(chip('non publiées')!.getAttribute('aria-pressed')).toBe('true');
    expect(play(1).drafts).toBe(true);
  });

  const pressed = () => el.querySelector('.play-mark')!.getAttribute('aria-pressed');

  it('a guest marks a question, before or after answering, and plays the marked ones', () => {
    setup();
    expect(el.querySelector('.play-marked')).toBeNull();
    play(1, 2);
    click('.play-mark');
    expect(pressed()).toBe('true');
    expect(localMarks('wp')).toEqual(['WP-001']);
    http.expectNone((r) => r.url.includes('/marks/'));
    click('.play-stop button');
    flush(BASE, INFO);
    expect(el.querySelector('.play-marked')!.textContent).toContain('(1)');
    click('.play-marked button');
    expect(flush(`${BASE}games/`, { id: null, cards: [card(1)] })).toEqual({ codes: ['WP-001'], drafts: false });
    expect(pressed()).toBe('true');
    click('.play-mark');
    expect(localMarks('wp')).toEqual([]);
  });

  it('an account marks on the server; a refusal puts the mark back as it was', () => {
    setup({ marked: ['WP-002'] }, true);
    play(1);
    expect(pressed()).toBe('false');
    click('.play-mark');
    expect(pressed()).toBe('true');
    let req = http.expectOne(`${BASE}marks/WP-001/`);
    expect(req.request.method).toBe('PUT');
    req.flush(null, { status: 204, statusText: 'x' });
    click('.play-mark');
    req = http.expectOne(`${BASE}marks/WP-001/`);
    expect(req.request.method).toBe('DELETE');
    req.flush({}, { status: 500, statusText: 'x' });
    fixture.detectChanges();
    expect(pressed()).toBe('true');
    expect(el.querySelector('.play-mark-error')).not.toBeNull();
    expect(el.querySelector('.play-skip')).toBeNull(); // the card itself is fine
    expect(localMarks('wp')).toEqual([]);
  });

  it('a mistake can be marked from the score', () => {
    setup();
    play(1);
    answer(1);
    flush(`${BASE}answers/`, verdict(1, false));
    click('.play-next button');
    click('.play-review .play-mark');
    expect(localMarks('wp')).toEqual(['WP-001']);
  });

  it('without any card there is nothing to start', () => {
    setup({ groups: [] });
    expect(el.textContent).toContain('Pas encore de carte');
    expect(el.querySelector('.play-start')).toBeNull();
  });

  it('a reloaded page goes on with the game', () => {
    setup();
    play(1, 2, 3);
    answer(0);
    flush(`${BASE}answers/`, verdict(1, true));
    click('.play-next button');
    fixture.destroy();
    TestBed.resetTestingModule();
    setup();
    expect(el.querySelector('.play-resume')!.textContent).toContain('carte 2 sur 3');
    click('.play-resume-go button');
    expect(el.textContent).toContain('Question 2');
    answer(0);
    flush(`${BASE}answers/`, verdict(2, true));
    click('.play-stop button');
    expect(el.querySelector('.play-score')!.textContent).toContain('2 / 2');
    click('.play-again button');
    flush(BASE, INFO);
    expect(el.querySelector('.play-resume')).toBeNull();
  });

  it('a game to resume can be given up, and is not offered to another account', () => {
    setup();
    play(1, 2);
    fixture.destroy();
    TestBed.resetTestingModule();
    setup();
    click('.play-resume-drop button');
    expect(el.querySelector('.play-resume')).toBeNull();
    expect(currentGame('wp', null)).toBeNull();
    rememberCurrent('wp', { user: 7, game: 3, turns: [{ card: card(1) as never, chosen: [], verdict: null }], index: 0 });
    expect(currentGame('wp', null)).toBeNull();
    expect(currentGame('wp', 7)?.game).toBe(3);
  });

  it('a game with unpublished cards is never kept on the device', () => {
    setup({ can_preview: true, groups: [{ category: 1, level: 1, count: 2, drafts: 3 }] });
    click('.play-drafts');
    play(1, 2);
    expect(JSON.stringify({ ...localStorage })).not.toContain('Question 1');
    // Left by the first release.
    localStorage.setItem('flashcards.play.current.wp', JSON.stringify({ user: null, game: null, drafts: true, turns: [{ card: card(1) }], index: 0, at: Date.now() }));
    expect(currentGame('wp', null)).toBeNull();
    expect(localStorage.getItem('flashcards.play.current.wp')).toBeNull();
  });

  it('the team opens the card in the editor, in a new tab; a player cannot', () => {
    setup({ can_preview: true });
    play(1);
    const link = el.querySelector<HTMLAnchorElement>('.play-edit')!;
    expect([link.getAttribute('href'), link.target]).toEqual(['/c/wp/cards/WP-001', '_blank']);
    fixture.destroy();
    TestBed.resetTestingModule();
    localStorage.clear();
    setup();
    play(1);
    expect(el.querySelector('.play-edit')).toBeNull();
  });

  it('reports a mistake; the next card starts afresh', async () => {
    setup();
    play(1, 2);
    click('.play-report');
    await fixture.whenStable();
    const box = el.querySelector<HTMLTextAreaElement>('.report-form textarea')!;
    box.value = ' La réponse est fausse ';
    box.dispatchEvent(new Event('input'));
    click('.report-send button');
    expect(flush(`${BASE}reports/`, {}, 429)).toEqual({ code: 'WP-001', comment: 'La réponse est fausse' });
    expect(el.querySelector('.report-form [role=alert]')).not.toBeNull();
    click('.report-send button');
    flush(`${BASE}reports/`, {});
    expect(el.querySelector('.play-reported')).not.toBeNull();
    answer(0);
    flush(`${BASE}answers/`, verdict(1, true));
    click('.play-next button');
    expect(el.querySelector('.play-report')).not.toBeNull();
    expect(el.querySelector('.play-reported')).toBeNull();
  });

  it('a tap enlarges the illustration', () => {
    setup();
    click('.play-start button');
    flush(`${BASE}games/`, { id: null, cards: [{ ...card(1), image_url: 'http://api.test/i.png' }] });
    click('.play-image button');
    expect(document.querySelector<HTMLImageElement>('.play-zoomed')!.src).toBe('http://api.test/i.png');
  });
});
