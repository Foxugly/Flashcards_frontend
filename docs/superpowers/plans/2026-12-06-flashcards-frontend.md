# Flashcards_frontend (SPA) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Angular SPA of Flashcards phase 1 — sign-in (JWT cookie + TOTP), account pages,
collection list, card list with filters, card editor (3 languages, answers, image, workflow
buttons, history), change log, owner settings — trilingual fr/nl/en, fleet layout standard.

**Architecture:** Clone of **Fleet_frontend** (Angular 22 standalone + signals, Optimus UI 2
Aura/emerald, Transloco, cookie-mode auth with TOTP, generated OpenAPI client, vitest) whose chrome
comes from the fleet reference `foxugly-ops/frontend-reference/foo-app`. Features call the
generated client (`src/app/api`) from the vendored `openapi/flashcards-api.yaml` (copy of
`Flashcards_server/openapi-schema.yaml`), guarded by an `api-drift` workflow.

**Tech Stack:** Angular 22.3, `@openng/optimus-ui` 2.x + themes + `@openng/icons`, Transloco 8,
`@sentry/angular`, openapi-generator-cli 7.21 (`typescript-angular`), vitest + jsdom.

**Spec:** `Flashcards_server/docs/superpowers/specs/2026-12-06-flashcards-design.md` (§3 roles,
§4/§4bis model + workflow, §5 log, §6 auth, §7 UI). API contract: `Flashcards_server/openapi-schema.yaml`.

## Global Constraints

- Repo `D:\Projects\WebstormProjects\Flashcards_frontend`, GitHub `Foxugly/Flashcards_frontend` (public), branch `main` (work on a branch + PR).
- **Never PrimeNG ≥ 22**; Optimus 2.x only. Production `angular.json`: `inlineCritical: false`; tabs carry `p-tab.p-tab { display: block; }`.
- UI languages **fr, nl, en only** (Renaud's decision, deviates from the 5-language standard); `public/i18n/{fr,nl,en}.json`, fr = source of truth, `i18n-parity.spec.ts`; formal « vous » / « u »; no hard-coded label or `aria-label`.
- Access token in memory only; refresh token = HttpOnly cookie (`X-Auth-Mode: cookie` + `withCredentials`) — copy Fleet's `core/auth`.
- API base URL only through `runtimeConfig()`; every API path starts with `/api/v1/`.
- Translated names from the API come as `{fr?, nl?, en?}`: display with `pickLang(map, uiLang, fallbackLang)` (UI language → collection reference language → first non-empty).
- Layout, page-header, empty-state, skeleton loading, `p-confirmdialog`, `p-message` for page errors, toasts only for transient confirmations — `STANDARD-frontend-layout.md`.
- Tab title « {page} — Flashcards » via `data.titleKey`.
- Turnstile widget on register and forgot-password (site key from `runtimeConfig().turnstileSiteKey`; hidden when empty).

## Review Focus

1. **Member whose token lacks the `mfa` claim** (403 `mfa_required` on any collection route) → the SPA signs out and sends to `/login` with a message, never loops (Task 3).
2. **Card list with every status unchecked** → means "no status filter" (all cards), not an empty list (Task 6).
3. **Saving a card while another member changed it** → the save wins (no locking in phase 1), and the editor reloads the server's version after save (Task 7).
4. **Leaving the card editor with unsaved changes** → a confirm guard (Task 7).
5. **Error codes from the API** (`transition_not_allowed`, `status_needs_correct_answer`, `card_not_publishable`, `invalid_image`, `language_not_in_collection`, `code_taken`, `invalid_code`, `category_in_use`, `status_in_use_or_initial`, `user_not_found`, `already_member`) → each has a translated message in all 3 catalogs (Task 4 `api-errors.ts` + parity test).

---

### Task 0 (Flashcards_server): Turnstile on register / password reset / resend

**Files:** `apps/accounts/turnstile.py` (copy `PushIT_server/accounts/turnstile.py`, `requests` → `httpx`), `apps/accounts/serializers.py`, `apps/accounts/views.py`, `config/settings.py` (`TURNSTILE_SECRET_KEY = _env("TURNSTILE_SECRET_KEY")`), `.env.example`, `openapi-schema.yaml`. Test `tests/test_turnstile.py`.

- [ ] Tests: with no secret, register works without `turnstile_token`; with `settings.TURNSTILE_SECRET_KEY="s"` and the verify call patched to False → register / password reset / resend return 400 `captcha_failed` and send nothing; patched True → 201/200.
- [ ] Implement: optional `turnstile_token` field on `RegisterSerializer` and `EmailSerializer`; views call `verify_turnstile_token(token, client_ip)` only when `turnstile_enabled()`. Regenerate the schema; PR, CI green, merge.

### Task 1: Skeleton (Fleet_frontend clone), i18n fr/nl/en, CI

**Files:** copy from `Fleet_frontend`: `angular.json`, `package.json` (name `flashcards-frontend`), `package-lock.json` (regenerate with `npm install`), `tsconfig*.json`, `openapitools.json` (generator key `flashcards-api`, input `openapi/flashcards-api.yaml`), `.github/workflows/{ci,api-drift,dependabot-automerge}.yml` (backend repo `Foxugly/Flashcards_server`), `.github/dependabot.yml` (Angular majors ignored), `.gitignore`, `.prettierrc`, `src/main.ts`, `src/index.html`, `src/styles*`, `src/app/app.ts`, `app.config.ts`, `src/app/core/**` (except Fleet-only `polling`, `last-visit`), `src/app/shared/components/**`, `src/testing/**`, `public/` (favicon only). Drop every Fleet feature.
- Rename: app title « Flashcards », `FleetTitleStrategy` → `AppTitleStrategy` (« {page} — Flashcards »), Sentry project `flashcards-frontend`, runtime config global `window.__FLASHCARDS__` (`apiBaseUrl`, `sentryDsn`, `turnstileSiteKey`).
- `core/i18n/available-languages.ts` = `['fr','nl','en']`; create `public/i18n/nl.json`; keep only chrome keys (topmenu, footer, user menu, language, theme, common, errors).
- `openapi/flashcards-api.yaml` = copy of the server schema; `npm run api:gen`.

**Interfaces — Produces:** `runtimeConfig(): {apiBaseUrl: string; sentryDsn: string; turnstileSiteKey: string}`; `LanguageService.current: Signal<'fr'|'nl'|'en'>`; `pickLang(map: Record<string,string>|undefined, lang: string, fallback: string): string` in `src/app/shared/i18n/pick-lang.ts`.

- [ ] Test `pick-lang.spec.ts`: UI lang present → it; absent → fallback; both absent → first non-empty; empty map → `''`.
- [ ] Test `i18n-parity.spec.ts` (copy) over fr/nl/en.
- [ ] `npm install`, `npx ng test --watch=false` PASS, `npm run build` PASS; commit `chore: skeleton from Fleet_frontend`.

### Task 2: Auth pages (login + TOTP, register, confirm, forgot, reset)

**Files:** copy Fleet `core/auth/**`, `features/auth/{login,mfa,auth-flow.ts}`; create `features/auth/{register,confirm-email,forgot-password,reset-password}/`, `shared/turnstile/` (copy PushIT_frontend `shared/turnstile/turnstile.ts`).

**Interfaces:**
- `AuthService.login(email, password, rememberMe): Promise<LoginStep>` where `LoginStep = {kind:'mfa'|'mfa_setup', mfaToken} | {kind:'signed_in'}` — the server returns tokens directly for accounts without TOTP (players): handle both shapes of `LoginResponse`.
- `AuthService.user: Signal<User|null>` with `memberships: {collection, role}[]`, `isSuperuser`, `uiLanguage`.
- Routes (public layout): `/login`, `/mfa`, `/register`, `/forgot-password`, `/:lang/confirm/:key`, `/:lang/reset/:key` (the `:lang` prefix comes from the mail links: set the UI language, then render).
- [ ] Tests: login with `{mfa_required}` → navigates `/mfa`; with `{access,user}` → navigates `/collections`; register posts `{email,password,first_name,last_name,ui_language,turnstile_token?}` and shows the « check your mailbox » state whatever the answer; **confirm page asks the password** and posts `{key,password}`, `invalid_key` → translated error + link to resend; reset posts `{key,new_password}`; `p-password` fields have `toggleMask`, no placeholder, `autocomplete` per standard.
- [ ] After sign-in, the UI language becomes `user.ui_language`; switching language when signed in PATCHes `/api/v1/auth/me/` `{ui_language}`.
- [ ] Commit `feat(auth): sign-in with TOTP and account pages`.

### Task 3: Collections home + access errors

**Files:** `features/collections/collections-list.component.*`, `features/collections/collection-create.component.*` (superadmin), `core/api/collection-context.service.ts`, `core/auth/api-error.interceptor.ts`.

**Interfaces — Produces:** `CollectionContext` (route `/c/:slug` resolver): `collection: Signal<Collection>`, `role: Signal<'owner'|'moderator'>`, `isOwner: Signal<boolean>`, `statuses`, `categories` (loaded once per collection, refreshable).
- [ ] Tests: list shows name (`pickLang`) + role tag + card link; empty → `app-empty-state` « Vous n'êtes membre d'aucune collection » (players see this); superadmin sees the green add button → create form (slug, prefix, languages multiselect fr/nl/en ordered, max level, name per language, owner email) → `POST /collections/`.
- [ ] Interceptor: 403 `mfa_required` → `auth.logout()` + `/login?reason=mfa` (message shown on login); 404 on a collection route → « Collection introuvable » page; no retry loop (Review Focus 1).
- [ ] Commit.

### Task 4: Shared card UI pieces

**Files:** `shared/cards/status-tag.component.ts` (colored `p-tag` from `{name,color}`), `shared/cards/lang-badges.component.ts` (FR/NL/EN chips, green = complete, grey = missing), `shared/cards/api-errors.ts` (`apiErrorKey(err): string` maps `{code}` → `errors.<code>` key, unknown → `errors.generic`, 0/5xx → `errors.network`, 429 → `errors.throttled`).
- [ ] Tests: `apiErrorKey` for each code in Review Focus 5, and a parity check that every `errors.<code>` key exists in fr/nl/en.
- [ ] Commit.

### Task 6: Card list `/c/:slug`

**Files:** `features/cards/card-list.component.*`, `features/cards/card-filters.component.*`, `features/cards/card-list.store.ts`.

- Filters (left panel on desktop, `p-drawer` on mobile): **statuses = checkbox list** (one `p-checkbox` per status, colored dot + name; none checked = all; user request), category (`p-select`, « Toutes »), level (`p-select` 1..max_level), active (tri-state Tous/Oui/Non), missing translation (`p-select` of collection languages), image (Tous/Avec/Sans), archived toggle, search box (debounced 300 ms, `q`).
- Filters live in the URL query (`?status=draft&status=validated&q=…`) so a filtered list can be shared and survives reload.
- Table (`p-table`, lazy, 50/page, server pagination): code, title (`pickLang`), category, level, `lang-badges`, image icon, `status-tag`, active (check icon). Row click → editor. Green « Nouvelle carte » button top-right. Skeleton while loading; empty-state when no result (with « Effacer les filtres »).
- [ ] Tests: checking two statuses calls `GET …/cards/?status=draft&status=validated`; unchecking all sends no `status` (Review Focus 2); URL ↔ filter round-trip; empty-state; title fallback when the UI language is missing.
- [ ] Commit.

### Task 7: Card editor `/c/:slug/cards/new` and `/c/:slug/cards/:code`

**Files:** `features/cards/card-editor.component.*`, `features/cards/answers-editor.component.*`, `features/cards/card-image.component.*`, `features/cards/card-history.component.*`, `features/cards/unsaved-changes.guard.ts`.

- Header: code (editable by owner only), status tag, **transition buttons from `available_transitions`** (label `pickLang`, fallback = target status name), active toggle (disabled with tooltip when `status.allows_active` is false), category, level, archive / restore (owner) with confirm dialog.
- Texts: language tabs (collection languages, reference first, completeness dot) **or** side-by-side mode (reference language read-only left, chosen target right) — toggle remembered in localStorage; fields title (250), content (textarea), explanation (textarea).
- Answers: list with per-language text (same tab/side-by-side mode), « bonne réponse » checkbox, up/down reorder (sort_order), add / remove; at least one answer row shown.
- Image: preview, upload (`accept="image/jpeg,image/png,image/webp"`, client check ≤ 5 MB), remove; errors via `apiErrorKey`.
- Save = one `PATCH` with the changed parts (`translations`, `answers` full list, `category_id`, `level`, `code`), then reload from the response (Review Focus 3). Transitions / active / image / archive are immediate actions (each its own call) — disabled while the form is dirty, with a hint « Enregistrez d'abord ».
- History tab: `GET …/cards/:code/changelog/` table (date, actor, field, language, before → after; long texts truncated with expand).
- [ ] Tests: dirty form + navigation → guard asks (Review Focus 4); save sends only changed languages; transition button posts `{to}` and refreshes buttons; `status_needs_correct_answer` shows the translated message; owner sees the code field, moderator does not; new card → `POST` then route to `/cards/<code>`.
- [ ] Commit.

### Task 8: Change log `/c/:slug/log`

**Files:** `features/log/change-log.component.*`.
- [ ] Table (lazy, 100/page): date, actor email, card code (link), object type, action, field, language, before → after (JSON rendered compactly; images as thumbnails link); filters: card code, actor, field, date range. Read-only: no action buttons at all. Test: filters → query params; card link routes to the editor.
- [ ] Commit.

### Task 9: Owner settings `/c/:slug/settings` (tabs; `isOwner` guard, others → 403 page)

**Files:** `features/settings/{collection-settings,members,categories,statuses,transitions}.component.*`.
- General: names/descriptions per UI language, collection languages (ordered, first = reference), max level.
- Members: list (owner first), add by email (`user_not_found` / `already_member` messages), remove with confirm.
- Categories: list with drag or up/down order, names per collection language, delete (`category_in_use`).
- Statuses: list (order, color picker, `allows_active` switch, initial radio, names), add (key slugified), delete (`status_in_use_or_initial`); turning `allows_active` off warns that active cards will be deactivated.
- Transitions: matrix or list « De → Vers », roles select (Owner / Owner + modérateurs), button label per language, add / delete.
- [ ] Tests: one per tab for the main call and one error code each. Commit.

### Task 10: Profile + docs + PR

- [ ] `/profile`: first/last name, UI language (PATCH `me/`), « Changer de mot de passe » link → forgot flow. `CLAUDE.md` + `README.md` (Fleet format). Full `ng test` + `npm run build` + `api:gen` drift clean; push branch, PR, CI green, merge; branch protection (`test`, `api-drift` required).
