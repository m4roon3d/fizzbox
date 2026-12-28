# fizzbox.

Browser toolbox web app (React + Vite + TypeScript + Tailwind), installable PWA. Repo m4roon3d/fizzbox.

- Hash routing only (`useHashMode()` returns true); vite `base: './'`. Never reintroduce root-absolute paths: use `resolveAssetUrl()`.
- Brand: display name "fizzbox." (lowercase, pink full stop via `.fz-wordmark-dot`); plain "fizzbox" in code, package and storage keys (`fz_*`, IndexedDB `fizzbox-local-db`).
- Design tokens live in `src/styles/tokens.css` (soft "soda" theme, Outfit display font). Don't bring back thick black borders or hard offset shadows.
- Keep the MIT credit to Vishal Arora (LICENSE, About page, README).
- Translations: every key must exist in all 22 files in `src/i18n/locales/` (`npm run check:i18n`).

## Ship

1. Branch, change, then run `npm run check:progress && npm run check:i18n && npx tsc --noEmit -p . && npm run test:unit && npm run build:web:no-tex`.
2. Open a PR and wait for CI (builds with the LaTeX engine too).
3. Deploy: GitHub Pages via the hand-started "Deploy to GitHub Pages" workflow (only after the owner says yes to publishing).
