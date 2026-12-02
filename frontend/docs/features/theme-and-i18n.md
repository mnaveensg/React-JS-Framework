# Theme (light/dark) and language

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |

## 1. Summary

Users choose **Light**, **Dark** or **System** (follows the device) and **English** or **Tamil**. Choices are remembered, apply instantly and the page never flashes the wrong theme while loading.

## 2. Why

Requirements: dark and light mode with Tailwind, and i18n. Both are chosen once in the header and respected everywhere without per-component work.

## 3. How it works (user view)

Header: the globe icon changes the language, the sun/moon icon changes the theme. Both are also available on the home and sign-in pages. The next visit remembers them (stored in this browser only).

## 4. How it works (technical view)

### Theme

- Tailwind 4 with a class-based dark variant declared in `src/index.css`: `@custom-variant dark (&:where(.dark, .dark *))`.
- **Design tokens**: colours are CSS variables defined for `:root` and `.dark` (`--c-app`, `--c-surface`, `--c-surface-muted`, `--c-line`, `--c-content`, `--c-content-muted`, shadow) and exposed as utilities (`bg-app`, `bg-surface`, `border-line`, `text-content`, `text-content-muted`). Components use these, so almost nothing needs `dark:` variants. Brand colours are the `brand-*` scale.
- State: Redux `ui.theme` (`light` | `dark` | `system`), persisted to `localStorage` under `app.theme` by a subscriber in `store.js`.
- `useThemeEffect()` (called in `App.jsx`) toggles the `dark` class on `<html>`; for `system` it also listens to the OS `prefers-color-scheme` changes.
- **No flash**: `public/theme-init.js` (loaded synchronously from `index.html`, before the app) reads the stored choice and sets the class before first paint. It is a separate file so a strict Content-Security-Policy (`script-src 'self'`) works.

### Language

- `i18next` + `react-i18next`, resources bundled from `src/i18n/locales/en.json` and `ta.json`. Detection order: `localStorage` key `app.language`, then the browser language; fallback English.
- Missing keys in another language fall back to English instead of showing a raw key.
- `<html lang>` is kept in sync (screen readers, browser translation). Dates and numbers are formatted with `Intl` and the active language (`lib/format.js`).
- Server-driven texts are also keys: `errors.<ERROR_CODE>` for API error codes and `notifications.<name>.title/message` for notifications, so the API never sends display text that must be translated.
- The font stack includes a Tamil-capable fallback.

## 5. Where the code is

| Area | File |
| --- | --- |
| Tokens and dark variant | `src/index.css` |
| Theme state | `src/store/slices/uiSlice.js`, `src/store/store.js` |
| Apply theme | `src/hooks/useTheme.js`, `public/theme-init.js` |
| Switchers | `src/components/layout/ThemeToggle.jsx`, `LanguageSwitcher.jsx` |
| i18n setup | `src/i18n/index.js`, `locales/*.json` |
| Languages list | `LANGUAGES` in `src/config/constants.js` |

## 6. Permissions

None; available to everyone, including signed-out visitors.

## 7. Rules for contributors

- All visible text uses `t('...')`; add the key to **both** locale files.
- Use token utilities (`bg-surface`, `text-content`, ...) instead of fixed colours (`bg-white`, `text-gray-900`). When a fixed colour is unavoidable (status colours), provide the `dark:` counterpart.
- Test every new screen in light, dark and Tamil (Tamil strings are longer: check truncation and wrapping).

## 8. Adding a language

1. Copy `en.json` to `xx.json` and translate (partial is fine, fallback is English).
2. Import it in `src/i18n/index.js` (`resources`).
3. Add `{ code: 'xx', label: 'Native name' }` to `LANGUAGES` in `src/config/constants.js`.

## 9. Changing the palette

Edit the variables in `src/index.css` (`:root` and `.dark`) and the `--color-brand-*` scale. Everything follows.

## 10. Testing and verification

Switch theme and language in the header, reload (choices persist), choose System and change the OS theme (follows live), hard-reload in dark mode (no white flash), look for raw keys such as `users.title` (a missing translation).

## 11. Known limits

- Preferences are per browser; they are not stored on the user's account.
- The Tamil translations were produced without a native review; have them checked before release.
