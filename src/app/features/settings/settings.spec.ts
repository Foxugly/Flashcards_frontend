import { HttpTestingController } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LanguageService } from '../../core/i18n/language.service';
import { By } from '@angular/platform-browser';
import { ColorPicker } from '@openng/optimus-ui/colorpicker';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { CollectionContext } from '../../core/api/collection-context';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { loadedContext } from '../../../testing/collection-context.testing';
import { SHAPES } from '../../../testing/shapes.testing';
import { CategoriesSettingsComponent } from './categories-settings.component';
import { DocumentsSettingsComponent } from './documents-settings.component';
import { ElementsSettingsComponent } from './elements-settings.component';
import { GeneralSettingsComponent } from './general-settings.component';
import { MembersSettingsComponent } from './members-settings.component';
import { SettingsComponent } from './settings.component';
import { SettingsTab } from './settings-base';
import { StatusesSettingsComponent } from './statuses-settings.component';
import { TextsSettingsComponent } from './texts-settings.component';
import { TransitionsSettingsComponent } from './transitions-settings.component';

const BASE = `${API}/api/v1/collections/wp`;
const bad = (code: string) => [{ code, detail: 'x' }, { status: 400, statusText: 'Bad Request' }] as const;

async function setup<T>(component: Type<T>, role: 'owner' | 'moderator' = 'owner') {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext(role)] });
  vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => {
    c.accept?.();
    return TestBed.inject(ConfirmationService);
  });
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  await fixture.whenStable(); // template-driven ngModel binds asynchronously
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;

function type(f: ComponentFixture<unknown>, selector: string, value: string) {
  const input = el(f).querySelector(selector) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  f.detectChanges();
}

function click(f: ComponentFixture<unknown>, selector: string) {
  (el(f).querySelector(`${selector} button, button${selector}`) as HTMLButtonElement).click();
  f.detectChanges();
}

async function settle(f: ComponentFixture<unknown>) {
  await f.whenStable();
  f.detectChanges();
}

describe('SettingsComponent', () => {
  it('is reserved to the owner', async () => {
    const { fixture } = await setup(SettingsComponent, 'moderator');
    expect(el(fixture).textContent).toContain("Vous n'avez pas le droit");
  });

  /** The page at that address; `answer` is what is chosen when it asks before leaving. */
  async function page(tab: string, answer = false) {
    // jsdom has no ResizeObserver; Optimus tabs watch their list size with it.
    globalThis.ResizeObserver ??= class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;
    localStorage.clear();
    localStorage.setItem('lang', 'fr');
    TestBed.configureTestingModule({
      providers: [...featureTestProviders([{ path: 'c/:slug/settings', component: SettingsComponent }]), loadedContext('owner')],
    });
    const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation(function (this: ConfirmationService, c) {
      if (answer) c.accept?.();
      return this;
    });
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(`/c/wp/settings?tab=${tab}`, SettingsComponent);
    harness.detectChanges();
    const root = harness.routeNativeElement as HTMLElement;
    const settle = async () => {
      await harness.fixture.whenStable();
      harness.detectChanges();
    };
    await settle();
    return {
      root, confirm, component,
      active: () => root.querySelector('p-tab[aria-selected=true]')!.textContent!.trim(),
      press: async (css: string) => {
        (root.querySelector(css) as HTMLElement).click();
        harness.detectChanges();
        await settle();
      },
      write: async (css: string, text: string) => {
        const input = root.querySelector(css) as HTMLInputElement;
        input.value = text;
        input.dispatchEvent(new Event('input'));
        await settle();
      },
    };
  }
  const tabAt = (n: number) => `p-tab:nth-of-type(${n})`;

  it('has six tabs, the active one taken from ?tab=', async () => {
    const { root } = await page('members');
    const tabs = [...root.querySelectorAll('p-tab')].map((t) => t.textContent!.trim());
    expect(tabs).toEqual(['Options', 'Catégories', 'Statuts et workflow', 'Membres', 'Documents de référence', 'Illustrations']);
    expect(root.querySelector('app-members-settings')).not.toBeNull();
    expect(root.querySelector('app-general-settings')).toBeNull();
    expect(root.querySelector('.settings-steps')).toBeNull();
  });

  it('the pages of the illustrations follow each other; their old addresses still work', async () => {
    const { root, press, active } = await page('texts');
    expect(active()).toBe('Illustrations');
    expect([...root.querySelectorAll('.settings-steps button')].map((b) => b.textContent!.trim())).toEqual(['Terrain', 'Décors', 'Éléments', 'Consignes']);
    expect(root.querySelector('app-texts-settings')).not.toBeNull();
    await press('[data-step=elements]');
    expect(root.querySelector('app-elements-settings')).not.toBeNull();
    expect(root.querySelector('[data-step=elements]')!.getAttribute('aria-current')).toBe('page');
    // Back from another tab: where one was.
    await press(tabAt(4));
    expect(root.querySelector('app-members-settings')).not.toBeNull();
    await press(tabAt(6));
    expect(root.querySelector('app-elements-settings')).not.toBeNull();
  });

  it('asks before what is typed is lost: refused, everything stays', async () => {
    const { root, press, write, confirm, component, active } = await page('options');
    await press(tabAt(4));
    expect(confirm).not.toHaveBeenCalled();
    await press(tabAt(1));
    expect(component.hasUnsavedChanges()).toBe(false);
    await write('#gen-image-avoid', 'Pas de texte.');
    expect(component.hasUnsavedChanges()).toBe(true);
    await press(tabAt(4));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect([active(), (root.querySelector('#gen-image-avoid') as HTMLTextAreaElement).value]).toEqual(['Options', 'Pas de texte.']);
  });

  it('accepted, it goes there and forgets', async () => {
    const { root, press, write, confirm, component, active } = await page('elements', true);
    await write('#element-new-name', 'Ballon');
    await press('[data-step=texts]');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(root.querySelector('app-texts-settings')).not.toBeNull();
    expect([active(), component.hasUnsavedChanges()]).toEqual(['Illustrations', false]);
  });
});

/** Each page says itself what would be lost. */
describe('unsaved settings', () => {
  const unsaved = (f: ComponentFixture<SettingsTab>) => f.componentInstance.unsaved();

  it('options: a change, until it is put back', async () => {
    const { fixture } = await setup(GeneralSettingsComponent);
    const old = (el(fixture).querySelector('#gen-image-avoid') as HTMLTextAreaElement).value;
    expect(unsaved(fixture)).toBe(false);
    type(fixture, '#gen-image-avoid', 'Non');
    expect(unsaved(fixture)).toBe(true);
    type(fixture, '#gen-image-avoid', old);
    expect(unsaved(fixture)).toBe(false);
  });

  it('options: who may play is sent, with the link to give', async () => {
    const { fixture, http } = await setup(GeneralSettingsComponent);
    expect(el(fixture).querySelector('.play-settings a')?.getAttribute('href')).toMatch(/\/wp\/play\/$/);
    (fixture.componentInstance as unknown as { playAccess: string }).playAccess = 'closed';
    expect(unsaved(fixture)).toBe(true);
    el(fixture).querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne((r) => r.method === 'PATCH');
    expect(req.request.body.play_access).toBe('closed');
  });

  it('options: the address changes, and the page follows', async () => {
    const { fixture, http } = await setup(GeneralSettingsComponent);
    const go = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const ctx = TestBed.inject(CollectionContext);
    expect(el(fixture).querySelector('.slug-warning')).toBeNull();
    type(fixture, '#gen-slug', 'Arbitres 2027');
    await settle(fixture);
    expect(el(fixture).querySelector('.slug-warning')).not.toBeNull();
    // Only a saved address can be given.
    expect(el(fixture).querySelector('.play-settings a')?.getAttribute('href')).toMatch(/\/wp\/play\/$/);
    el(fixture).querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne((r) => r.method === 'PATCH');
    expect(req.request.url).toBe(`${BASE}/`);
    expect(req.request.body.slug).toBe('arbitres-2027');
    req.flush({ ...ctx.collection()!, slug: 'arbitres-2027' });
    expect(unsaved(fixture)).toBe(false);
    expect(go).toHaveBeenCalledWith(['/c', 'arbitres-2027', 'settings'], { replaceUrl: true });
    http.expectNone((r) => r.url.startsWith(`${BASE}/`));
  });

  it('options: nothing more to lose once saved', async () => {
    const { fixture, http } = await setup(GeneralSettingsComponent);
    type(fixture, '#gen-image-avoid', 'Non');
    el(fixture).querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne((r) => r.method === 'PATCH').flush(TestBed.inject(CollectionContext).collection());
    expect(unsaved(fixture)).toBe(false);
  });

  it('elements: a row that was started', async () => {
    const { fixture } = await setup(ElementsSettingsComponent);
    expect(unsaved(fixture)).toBe(false);
    type(fixture, '#element-new-name', 'Ballon');
    expect(unsaved(fixture)).toBe(true);
  });
});

describe('ownership transfer (Membres)', () => {
  it('the owner offers the collection to a moderator, then can cancel', async () => {
    const { fixture, http } = await setup(MembersSettingsComponent);
    http.expectOne(`${BASE}/members/`).flush([
      { id: 1, email: 'o@x.be', first_name: '', last_name: '', role: 'owner', created_at: '' },
      { id: 2, email: 'm@x.be', first_name: '', last_name: '', role: 'moderator', created_at: '' },
    ]);
    await settle(fixture);
    click(fixture, '.member-transfer');
    const req = http.expectOne(`${BASE}/transfer/`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ member_id: 2 });
  });

  it('shows a pending offer with a cancel button', async () => {
    localStorage.setItem('lang', 'fr');
    TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext('owner')] });
    vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => {
      c.accept?.();
      return TestBed.inject(ConfirmationService);
    });
    const ctx = TestBed.inject(CollectionContext);
    ctx.collection.update((c) => ({ ...c!, pending_transfer: { to_email: 'm@x.be', created_at: '' } }));
    const fixture = TestBed.createComponent(MembersSettingsComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${BASE}/members/`).flush([]);
    await settle(fixture);
    expect(el(fixture).textContent).toContain('m@x.be');
    click(fixture, '.transfer-cancel');
    expect(http.expectOne(`${BASE}/transfer/`).request.method).toBe('DELETE');
  });
});

describe('GeneralSettingsComponent', () => {
  it('saves the names and the maximum level', async () => {
    const { fixture, http } = await setup(GeneralSettingsComponent);
    type(fixture, '#gen-name-nl', 'WP-reglement');
    click(fixture, '.settings-save');
    const req = http.expectOne(`${BASE}/`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.translations.nl).toEqual({ name: 'WP-reglement', description: '' });
    expect(req.request.body.max_level).toBe(3);
    expect(req.request.body.code_digits).toBe(3);
    expect(req.request.body.code_prefix).toBe('WP');
    expect(req.request.body.languages).toEqual(['fr', 'nl', 'en']);
  });
});

describe('GeneralSettingsComponent — language tabs', () => {
  it('shows the language choice first, then one tab per language used', async () => {
    const { fixture } = await setup(GeneralSettingsComponent);
    const form = el(fixture).querySelector('form')!;
    const legend = form.querySelector('legend')!;
    const tabs = form.querySelector('.language-tabs')!;
    expect(legend.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(Array.from(tabs.querySelectorAll('p-tab')).map((t) => t.textContent?.trim())).toEqual(['Français', 'Nederlands', 'English']);
    (form.querySelector('#gen-lang-nl') as HTMLInputElement).click();
    fixture.detectChanges();
    await settle(fixture);
    expect(tabs.querySelectorAll('p-tab').length).toBe(2);
    expect(form.querySelector('#gen-name-nl')).toBeNull();
  });
});

describe('GeneralSettingsComponent — card codes', () => {
  it('edits the prefix (upper-cased) and shows the next code it gives', async () => {
    const { fixture, http } = await setup(GeneralSettingsComponent);
    expect(el(fixture).querySelector('.next-code')?.textContent).toContain('WP-087');
    type(fixture, '#gen-code-prefix', 'rwp');
    expect(el(fixture).querySelector('.next-code')?.textContent).toContain('RWP-087');
    click(fixture, '.settings-save');
    expect(http.expectOne(`${BASE}/`).request.body.code_prefix).toBe('RWP');
  });
});

describe('GeneralSettingsComponent — reference plan', () => {
  function choose(f: ComponentFixture<unknown>, file: File) {
    const input = el(f).querySelector('.image-plan input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    f.detectChanges();
  }

  it('uploads a plan, and keeps the texts being typed', async () => {
    const { fixture, http } = await setup(GeneralSettingsComponent);
    expect(el(fixture).querySelector('.image-plan img')).toBeNull();
    expect(el(fixture).querySelector('.image-plan-remove')).toBeNull();
    type(fixture, '#gen-image-avoid', 'Pas de texte.');
    choose(fixture, new File(['x'], 'plan.png', { type: 'image/png' }));
    const req = http.expectOne(`${BASE}/image-plan/`);
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('image')).toBeInstanceOf(File);
    req.flush({});
    await settle(fixture);
    expect((el(fixture).querySelector('#gen-image-avoid') as HTMLTextAreaElement).value).toBe('Pas de texte.');
  });

  it('refuses an SVG before sending it', async () => {
    const { fixture, http } = await setup(GeneralSettingsComponent);
    choose(fixture, new File(['x'], 'plan.svg', { type: 'image/svg+xml' }));
    http.expectNone(`${BASE}/image-plan/`);
    expect(el(fixture).querySelector('.image-plan [role=alert]')?.textContent).toContain('JPEG');
  });

  it('shows the plan and removes it', async () => {
    const { fixture, http } = await setup(GeneralSettingsComponent);
    const ctx = TestBed.inject(CollectionContext);
    ctx.collection.set({ ...ctx.collection()!, image_plan_url: 'https://x.test/plan.png' });
    fixture.detectChanges();
    expect(el(fixture).querySelector('.image-plan img')?.getAttribute('src')).toBe('https://x.test/plan.png');
    click(fixture, '.image-plan-remove');
    expect(http.expectOne(`${BASE}/image-plan/`).request.method).toBe('DELETE');
  });
});

describe('MembersSettingsComponent', () => {
  it('lists members and adds one by email; shows user_not_found', async () => {
    const { fixture, http } = await setup(MembersSettingsComponent);
    http.expectOne(`${BASE}/members/`).flush([{ id: 1, email: 'o@x.be', first_name: '', last_name: '', role: 'owner', created_at: '' }]);
    await settle(fixture);
    expect(el(fixture).textContent).toContain('o@x.be');
    type(fixture, '#member-email', 'ghost@x.be');
    click(fixture, '.member-add');
    const req = http.expectOne((r) => r.method === 'POST' && r.url === `${BASE}/members/`);
    expect(req.request.body).toEqual({ email: 'ghost@x.be' });
    req.flush(...bad('user_not_found'));
    await settle(fixture);
    expect(el(fixture).textContent).toContain('Aucun compte confirmé');
  });
});

describe('CategoriesSettingsComponent', () => {
  it('adds a category and explains category_in_use on delete', async () => {
    const { fixture, http } = await setup(CategoriesSettingsComponent);
    type(fixture, '#cat-new-fr', 'Penalty');
    click(fixture, '.category-add');
    const req = http.expectOne(`${BASE}/categories/`);
    expect(req.request.body).toEqual({ translations: { fr: { name: 'Penalty' } }, sort_order: 1 });
    req.flush({ id: 8, sort_order: 1, name: { fr: 'Penalty' } }, { status: 201, statusText: 'Created' });
    await settle(fixture);
    http.match(() => true).forEach((r) => r.flush([]));
    click(fixture, '.category-delete');
    http.expectOne(`${BASE}/categories/7/`).flush(...bad('category_in_use'));
    await settle(fixture);
    expect(el(fixture).textContent).toContain('Des cartes utilisent encore cette catégorie');
  });

  it('offers to translate the missing names, and nothing when all are there', async () => {
    const { fixture, http } = await setup(CategoriesSettingsComponent);
    const ctx = TestBed.inject(CollectionContext);
    const show = async (name: Record<string, string>) => {
      ctx.categories.set([{ id: 7, sort_order: 0, name }]);
      fixture.detectChanges();
      await settle(fixture);
    };
    const button = () => el(fixture).querySelector('.category-translate');
    await show({ fr: 'Ballon', nl: 'Bal', en: 'Ball' });
    expect(button()).toBeNull();
    await show({ nl: 'Bal' }); // no reference name to translate from
    expect(button()).toBeNull();
    await show({ fr: 'Ballon', nl: 'Bal' });
    expect(button()!.textContent).toContain('FR');
    click(fixture, '.category-translate');
    const req = http.expectOne(`${BASE}/categories/translate/`);
    expect(req.request.method).toBe('POST');
    expect((el(fixture).querySelector('.category-translate button') as HTMLButtonElement).disabled).toBe(true);
    req.flush(...bad('ai_unavailable'));
    await settle(fixture);
    expect(el(fixture).textContent).toContain('Claude ne répond pas');
  });
});

describe('ElementsSettingsComponent', () => {
  it('shows and changes the name in the language of the site', async () => {
    const { fixture, http } = await setup(ElementsSettingsComponent);
    const ball = { name: 'Ballon', names: { nl: 'Bal' }, kind: 'object', size: 0.22, text: 'le ballon' };
    TestBed.inject(CollectionContext).collection.update((c) => ({ ...c!, languages: ['fr', 'nl', 'en'], marker_elements: [ball], marker_shapes: SHAPES }));
    TestBed.inject(LanguageService).switchLanguage('nl');
    await settle(fixture);
    const input = el(fixture).querySelector('.element-name') as HTMLInputElement;
    expect(input.value).toBe('Bal');
    input.value = 'De bal';
    input.dispatchEvent(new Event('change'));
    expect(http.expectOne(`${BASE}/`).request.body).toEqual({ marker_elements: [{ ...ball, names: { nl: 'De bal' } }] });
  });

  it('adds, changes and deletes what can be placed', async () => {
    const { fixture, http } = await setup(ElementsSettingsComponent);
    const ctx = TestBed.inject(CollectionContext);
    const player = { name: 'Joueur', kind: 'water', size: 0.38, text: 'joueur' };
    ctx.collection.update((c) => ({ ...c!, marker_elements: [player], marker_shapes: SHAPES }));
    await settle(fixture);
    const sent = async (list: unknown[]) => {
      const req = http.expectOne(`${BASE}/`);
      expect(req.request.body).toEqual({ marker_elements: list });
      req.flush({ ...ctx.collection(), marker_elements: list });
      await settle(fixture);
    };
    type(fixture, '#element-new-name', 'Chrono');
    const kind = el(fixture).querySelector('#element-new-kind') as HTMLSelectElement;
    kind.value = 'object';
    kind.dispatchEvent(new Event('change'));
    click(fixture, '.element-add');
    const clock = { name: 'Chrono', kind: 'object', size: 0.22, text: '', color: '#ff2fd0' };
    await sent([player, clock]);
    const change = (css: string, value: string) => {
      const input = el(fixture).querySelector(css) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('change'));
    };
    change('.element-name', ' ');
    change('.element-size', '50');
    http.expectNone(`${BASE}/`); // refused here: the old values come back
    expect((el(fixture).querySelector('.element-name') as HTMLInputElement).value).toBe('Joueur');
    change('.element-text', 'joueur blanc');
    await sent([{ ...player, text: 'joueur blanc' }, clock]);
    const picker = fixture.debugElement.query(By.directive(ColorPicker));
    for (const value of ['#111111', '#1565c0']) picker.triggerEventHandler('onChange', { value });
    http.expectNone(`${BASE}/`); // still choosing: saved once, when it closes
    picker.triggerEventHandler('onHide', {});
    await sent([{ ...player, text: 'joueur blanc', color: '#1565c0' }, clock]);
    click(fixture, '.element-delete');
    await sent([clock]);
    expect(el(fixture).querySelectorAll('.element-row').length).toBe(1);
  });
});

describe('TextsSettingsComponent', () => {
  it('changes one text, puts it back, changes the template', async () => {
    const { fixture, http } = await setup(TextsSettingsComponent);
    const ctx = TestBed.inject(CollectionContext);
    const text = (key: string, value: string, changed = false) => ({ key, text: value, changed });
    const saved = async (body: unknown, ai_texts: unknown) => {
      const req = http.expectOne(`${BASE}/`);
      expect(req.request.body).toEqual(body);
      req.flush({ ...ctx.collection(), ai_texts });
      await settle(fixture);
    };
    ctx.collection.update((c) => ({ ...c!, ai_texts: [text('audience', 'referees'), text('scale', 'Une tête'), text('later', 'x')] }));
    await settle(fixture);
    // A text this screen does not know yet is shown too.
    expect(el(fixture).querySelector('[data-group=checks] [data-key=later]')).not.toBeNull();
    expect(el(fixture).querySelector('.texts-save')).toBeNull();
    type(fixture, '#text-scale', 'Deux têtes');
    type(fixture, '#text-audience', 'coaches');
    click(fixture, '[data-key=scale] .texts-save');
    await saved({ ai_texts: { scale: 'Deux têtes' } }, [text('audience', 'referees'), text('scale', 'Deux têtes', true)]);
    expect((el(fixture).querySelector('#text-audience') as HTMLTextAreaElement).value).toBe('coaches'); // still being typed
    expect(fixture.componentInstance.unsaved()).toBe(true);
    click(fixture, '[data-key=audience] .texts-cancel');
    expect(el(fixture).querySelector('.texts-save')).toBeNull();
    expect(fixture.componentInstance.unsaved()).toBe(false);
    click(fixture, '.texts-reset');
    await saved({ ai_texts: { scale: null } }, [text('audience', 'referees'), text('scale', 'Une tête')]);
    expect(el(fixture).querySelector('.texts-reset')).toBeNull();
    const preset = el(fixture).querySelector('#texts-preset') as HTMLSelectElement;
    preset.value = 'blank';
    preset.dispatchEvent(new Event('change'));
    await saved({ preset: 'blank' }, []);
  });
});

describe('StatusesSettingsComponent', () => {
  it('turns activation off (after a warning) and explains a refused delete', async () => {
    const { fixture, http } = await setup(StatusesSettingsComponent);
    (el(fixture).querySelector('#status-active-validated') as HTMLInputElement).click();
    fixture.detectChanges();
    const req = http.expectOne(`${BASE}/statuses/validated/`);
    expect(req.request.body).toEqual({ allows_active: false });
    req.flush({});
    await settle(fixture);
    http.match(() => true).forEach((r) => r.flush([]));
    click(fixture, '.status-delete');
    http.expectOne(`${BASE}/statuses/draft/`).flush(...bad('status_in_use_or_initial'));
    await settle(fixture);
    expect(el(fixture).textContent).toContain('statut initial');
  });
});

describe('TransitionsSettingsComponent', () => {
  it('adds a transition with its roles', async () => {
    const { fixture, http } = await setup(TransitionsSettingsComponent);
    http.expectOne(`${BASE}/transitions/`).flush([]);
    await settle(fixture);
    const component = fixture.componentInstance as TransitionsSettingsComponent;
    component['draft'] = { from: 'to_validate', to: 'validated', allowed_roles: 'owner' };
    click(fixture, '.transition-add');
    const req = http.expectOne((r) => r.method === 'POST' && r.url === `${BASE}/transitions/`);
    expect(req.request.body).toEqual({ from: 'to_validate', to: 'validated', allowed_roles: 'owner' });
  });
});

describe('Settings tables — add rows aligned with the columns', () => {
  it('categories: one header per language, the add row in the same table', async () => {
    const { fixture } = await setup(CategoriesSettingsComponent);
    const table = el(fixture).querySelector('.settings-table')!;
    expect([...table.querySelectorAll('thead th')].map((t) => t.textContent!.trim()).slice(0, 3)).toEqual(['Nom FR', 'Nom NL', 'Nom EN']);
    expect(table.querySelectorAll('tfoot td input').length).toBe(3);
  });

  it('statuses: the add row sends every language typed', async () => {
    const { fixture, http } = await setup(StatusesSettingsComponent);
    type(fixture, '#status-new-key', 'revue');
    type(fixture, '#status-new-name-fr', 'Revue');
    type(fixture, '#status-new-name-nl', 'Review');
    click(fixture, '.status-add');
    const req = http.expectOne(`${BASE}/statuses/`);
    expect(req.request.body.translations).toEqual({ fr: { name: 'Revue' }, nl: { name: 'Review' } });
  });

  it('transitions: the add row carries the button labels', async () => {
    const { fixture, http } = await setup(TransitionsSettingsComponent);
    http.expectOne(`${BASE}/transitions/`).flush([]);
    await settle(fixture);
    const component = fixture.componentInstance as TransitionsSettingsComponent;
    component['draft'] = { from: 'draft', to: 'to_validate', allowed_roles: 'owner_moderator' };
    type(fixture, '#transition-new-label-nl', 'Ter validatie');
    click(fixture, '.transition-add');
    const req = http.expectOne((r) => r.method === 'POST' && r.url === `${BASE}/transitions/`);
    expect(req.request.body.translations).toEqual({ nl: { label: 'Ter validatie' } });
  });
});

describe('F2 removing the proposed moderator', () => {
  it('reloads the collection so a stale pending offer disappears', async () => {
    const { fixture, http } = await setup(MembersSettingsComponent);
    const reload = vi.spyOn(TestBed.inject(CollectionContext), 'reload').mockResolvedValue();
    http.expectOne(`${BASE}/members/`).flush([
      { id: 2, email: 'm@x.be', first_name: '', last_name: '', role: 'moderator', created_at: '' },
    ]);
    await settle(fixture);
    click(fixture, '.member-remove');
    http.expectOne(`${BASE}/members/2/`).flush(null);
    await settle(fixture);
    expect(reload).toHaveBeenCalled();
  });
});

describe('Documents de référence', () => {
  const DOC = {
    id: 3, title: 'Règlement', language: 'fr', source_name: 'r.pdf', pages: 10, pages_done: 10,
    state: 'ready', error: '', length: 1200, created_at: '2026-12-07T08:00:00Z', updated_at: '2026-12-07T08:00:00Z',
  };

  it('lists the documents and uploads a PDF with its title and language', async () => {
    const { fixture, http } = await setup(DocumentsSettingsComponent);
    http.expectOne(`${BASE}/documents/`).flush([DOC]);
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain('Règlement');
    expect(el(fixture).textContent).toContain('Prêt (1200 caractères)');
    const input = el(fixture).querySelector('p-fileupload input[type=file]') as HTMLInputElement;
    const file = new File(['%PDF'], 'regles-2026.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await settle(fixture);
    click(fixture, '.document-add');
    const req = http.expectOne(`${BASE}/documents/`);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.get('title')).toBe('regles-2026');
    expect(body.get('language')).toBe('fr');
    req.flush({ ...DOC, id: 4, state: 'converting', pages_done: 0 }, { status: 201, statusText: 'Created' });
    http.expectOne(`${BASE}/documents/`).flush([DOC]);
  });

  it('opens the Markdown and saves a correction', async () => {
    const { fixture, http } = await setup(DocumentsSettingsComponent);
    http.expectOne(`${BASE}/documents/`).flush([DOC]);
    fixture.detectChanges();
    click(fixture, '.document-open');
    http.expectOne(`${BASE}/documents/3/`).flush({ ...DOC, markdown: '## 17.4.1' });
    await settle(fixture);
    const area = document.querySelector('.document-markdown') as HTMLTextAreaElement;
    area.value = '## 17.4.1\nTexte corrigé';
    area.dispatchEvent(new Event('input'));
    await settle(fixture);
    (document.querySelector('.document-save button') as HTMLButtonElement).click();
    const req = http.expectOne(`${BASE}/documents/3/`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ markdown: '## 17.4.1\nTexte corrigé' });
  });
});
