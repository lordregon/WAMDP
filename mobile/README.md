# Orvia — mobile app

React Native (Expo SDK 58) app of Orvia: an assistant that answers from **the documents imported in a
workspace**, whatever their subject. It is used by **members, guests and document managers**; platform
administrators use the web portal, and a document manager also gets the Import screen here.

Screens adapt to the signed-in person through **permissions**, never through a role name.

## Getting started

```bash
npm install
npm run android      # Android emulator or device
npm start            # dev server (then press "a" for Android)
```

The API base URL comes from the environment, not from the code:

```bash
# mobile/.env  (read by src/services/api/client.ts)
EXPO_PUBLIC_API_URL=http://10.0.2.2:8084     # Android emulator; use the LAN IP on a device
```

## Architecture — MVVM

Four layers, one direction of dependency:

```
route (src/app/**)  →  view (src/views/**)  →  view-model (src/view-models/**)  →  service (src/services/**)
                              ↑                                                    ↓
                        components/ui                                      models (src/models)
```

| Layer | Folder | Rule |
|---|---|---|
| **Route** | `src/app/` | Only expo-router files. A route renders one view and reads its params; no state, no fetching. |
| **View** | `src/views/<feature>/` | Presentation only: it renders what the view-model gives it and calls its actions. It never calls a service. |
| **View-model** | `src/view-models/<feature>/` | A hook per screen (`useChatListViewModel`, `useSpaceDocumentsViewModel`…). It owns the state, derives what the view shows and calls services. |
| **Model** | `src/models/` | Domain types (`Chat`, `DocumentItem`, `Space`, `SavedAnswer`, `ScreenState`…), mirroring the API. No logic. |
| **Service** | `src/services/` | What talks to the outside: `api/client.ts` (HTTP), `auth/` (who is signed in), `storage/schema.ts` (SQLite), `permissions.ts` (what they may do). |

Cross-feature pieces live in `src/components/` (`ui/` the kit, `brand/` the logo, `chat/` and `markdown/`
the conversation widgets kept from the template) and in `src/theme/` (colours, fonts, theme provider).

Rules of the house:

- **A view never imports a service** — if a screen needs data, the view-model exposes it.
- **A view-model never imports React Native UI** — it returns plain data and callbacks.
- **A route never holds logic** — it maps URL params to the view.

## Screens and the tab bar

The tab bar is built from `src/services/permissions.ts`: each tab declares the permission it needs and
`visibleTabs(role)` filters them.

| Tab | Permission | Member | Guest | Contributor | Contributor + `documents:manage` |
|---|:--:|:--:|:--:|:--:|:--:|
| Chat (assistant) | — | ✅ | ✅ | ✅ | ✅ |
| Library (spaces → documents → viewer) | `documents:read` | ✅ | ✅ | ✅ | ✅ |
| Import (file → processing) | `import:use` | — | — | — | ✅ |
| Saved answers | `answers:save` | ✅ | — | ✅ | ✅ |
| Profile | — | ✅ | ✅ | ✅ | ✅ |

Detail screens are pushed over the tabs: `library/[spaceId]`, `library/document/[documentId]`, and
`groups` ("Mes groupes", reached from the history drawer and from Profile).

The assistant follows the pattern of a web AI app: after the sign-in the app lands on a **new
conversation** (`/chat`), and the previous conversations live in a **drawer** that slides in from the left
— opened from the menu button of the header — with a "new conversation" shortcut, the groups of the person
and the history grouped by day. Opening a chat pushes `chat/[id]` with the same composer.

Profile lists the rights ("Import de documents", "Lecture hors ligne", "Enregistrer des réponses") and
holds the two preferences: **language (FR/EN)** and **appearance (system/light/dark)**.

### Reviewing the variants

There is no sign-in yet. Profile has a **demo role** switch (Membre / Invité / Contributeur / Contributeur
– gestion de documents) that changes the visible tabs and screens on the spot. Every list also has a small
**state switcher** (Normal / Vide / Chargement / Erreur) to review those layouts. Both go away with the
data integration.

## Brand and theme

- `assets/brand/orvia-wordmark.png` and `orvia-mark.png` come from the web portal
  (`web/public/assets/images/logo.png`), so the app and the portal show the same logo.
- The app icon, Android adaptive icon, monochrome icon, splash and web favicon are generated from those
  files (`assets/images/`).
- Fonts: **Glacial Indifference**, the family of the portal (`assets/fonts/`), loaded with `expo-font` in
  `src/app/_layout.tsx`. Titles, buttons and the brand use it; body copy and chat messages keep the system
  font for legibility.
- Colours: the palette of the portal (`#096DD9` primary, `#023B95` deep blue, its success/danger/warning
  badges). They exist twice on purpose — `src/theme/tokens.ts` for JavaScript and `src/global.css` as
  Tailwind tokens — with the same values.
- **Dark mode is its own palette**, not a dimmed light one: a deeper background (`#0B0E12`) with cards two
  steps above it (`#151A20` / `#1A2027`), borders bright enough to draw the cards (`#2B343E`), a lighter
  brand blue (`#5AA8FF`) that keeps contrast on dark surfaces, and softened shadows (edges do the work on
  dark). Light and dark are switched from Profile (system / light / dark).

## Internationalisation

French first, English too. Dictionaries are in `src/i18n/dictionaries.ts`; `src/i18n/index.tsx` provides
`useI18n()` (`t.chat.emptyTitle`, `language`, `setLanguage`). French is the default and the fallback, and
the language is chosen in Profile. No device-locale detection yet.

## What is real and what is not (issue #131 scope)

This issue is **screens and structure only**: no authentication, no API call, no database.

| Piece | State |
|---|---|
| Routes, views, view-models, models, UI kit, theme, fonts, logo, i18n, permissions | Working |
| Data on the screens | `src/demo/demo-data.ts` (demo workspace, groups, documents, conversations, saved answers) |
| Session | Demo role (`src/services/auth/session.ts`); the Google button only opens the tabs |
| API client | `src/services/api/client.ts`: base URL from the environment, one stubbed `getHealth()` |
| SQLite | `src/services/storage/schema.ts`: the tables and indexes, nothing executed yet |
| Import | The picker, the chosen file and the three processing steps are visual |

The next issues plug in behind these layers: authentication, conversation streaming, documents and offline
sync, import, saved answers.

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
```
