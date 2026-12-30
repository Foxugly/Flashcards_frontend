# CLAUDE.md

Flashcards_frontend: Angular 22 SPA (standalone components, signals, Optimus UI 2 Aura/emerald,
Transloco fr/nl/en) over `Foxugly/Flashcards_server`. Fleet-wide rules: `~/.claude/CLAUDE.md`,
`OPERATIONS.md`, foxugly-ops `STANDARD-frontend-layout.md`. Design: the server repo's
`docs/superpowers/specs/2026-12-06-flashcards-design.md`.

**Public repo:** never commit a secret or real personal data.

## Layout

- `src/app/core/`: `auth` (cookie-mode JWT, TOTP for owners/moderators/superadmin, players signed in
  directly), `api` (`CollectionContext` for `/c/:slug`, `mfa_required` interceptor), `i18n`
  (switcher, `UserLanguageSync` = UI language ↔ profile), `layout`, `title`, `runtime-config.ts`
  (`window.__FLASHCARDS__`: `apiBaseUrl`, `turnstileSiteKey`, `sentry`).
- `src/app/features/`: `auth` (login, mfa, `account/` register / confirm (asks the password) /
  forgot / reset), `collections` (list, superadmin create, `/c/:slug` shell + tabs), `cards` (list
  with URL filters, editor + model + history, unsaved-changes guard), `log`, `settings` (owner),
  `profile`.
- `src/app/features/play/`: the player screen `/:slug/play`, open to guests (`canMatch` picks the shell);
  a guest's scores stay in `localStorage` (`play-memory.ts`), an account's on the server.
  A game in progress is kept in `localStorage` (7 days, same account) to go on after a reload;
  never with unpublished cards, and signing out deletes it.
- `src/app/shared/`: `cards/` (`apiErrorKey`, status tag, language badges), `i18n/pickLang`,
  `turnstile/`, `components/` (auth-card, page-header, empty-state).
- `src/app/api/`: generated client — never edit; `npm run api:gen` from `openapi/flashcards-api.yaml`
  (a copy of the server's `openapi-schema.yaml`; the `api-drift` workflow checks it).

## Commands (Windows)

- Tests: `npx ng test --watch=false`; build: `npm run build`; client: `npm run api:gen`.
- Dev: `npx ng serve --host 127.0.0.1` (same-site with the API on 127.0.0.1:8000).

## Conventions

- Translated names from the API are `{fr?, nl?, en?}` maps: show them with
  `CollectionContext.text()` / `pickLang` (UI language → reference language → first).
- Every API error goes through `apiErrorKey` (a new server error code = a key in
  `API_ERROR_CODES` + `errors.<code>` in fr, nl and en; a spec checks it).
- Card list filters live in the URL query (`?status=a&status=b…`).
- No hard-coded label or `aria-label`: Transloco keys in fr, nl and en (`i18n-parity.spec.ts`).
- Access token in memory only; refresh token = HttpOnly cookie.
