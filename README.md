# Flashcards_frontend

Angular 22 SPA of **Flashcards**: multilingual flashcard collections (FR / NL / EN) edited by an
owner and moderators, with a per-collection review workflow and a read-only change log. API:
[Flashcards_server](https://github.com/Foxugly/Flashcards_server).

## Local run

```powershell
npm install
npx ng serve --host 127.0.0.1   # http://127.0.0.1:4200, API expected on http://127.0.0.1:8000
```

Tests: `npx ng test --watch=false` · production build: `npm run build` · API client:
`npm run api:gen` after copying the server's `openapi-schema.yaml` to `openapi/flashcards-api.yaml`.

## Pages

- Sign in (TOTP for owners and moderators), create an account, confirm the address, reset the password.
- **Collections** → **Cards** (filters: statuses, category, level, active, missing translation,
  image, archived, search) → **card editor** (languages in tabs or side by side, answers, image,
  workflow buttons, activation, history).
- **Log** of the collection (read-only) and **Settings** for the owner (general, members,
  categories, statuses, transitions).
