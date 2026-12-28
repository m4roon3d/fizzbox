# fizzbox.

Browser toolbox web app (React + Vite + TypeScript + Tailwind), installable PWA. Repo m4roon3d/fizzbox.

- Hash routing only (`useHashMode()` returns true); vite `base: './'`. Never reintroduce root-absolute paths: use `resolveAssetUrl()`.
- Brand: display name "fizzbox." (lowercase, pink full stop via `.fz-wordmark-dot`); plain "fizzbox" in code, package and storage keys (`fz_*`, IndexedDB `fizzbox-local-db`).
- Design tokens live in `src/styles/tokens.css` (warm paper palette, Inter, colour-coded tool tiles, gentle motion that respects reduced-motion). Keep fizzbox.'s own name, logo and wording; never copy jellykit.site branding or text.
- Keep the MIT credit to Vishal Arora (LICENSE, About page, README).
- Android app: Capacitor 8 in `android/` (app id `io.github.m4roon3d.fizzbox`), web files from `dist-app/` (`scripts/prepare-app.mjs`). Phone-only code goes in `src/native/` and must do nothing in the browser. Keep the iPhone path open: no Android-only logic in shared web code.
- Translations: every key must exist in all 22 files in `src/i18n/locales/` (`npm run check:i18n`).

## Ship

1. Branch, change, then run `npm run check:progress && npm run check:i18n && npx tsc --noEmit -p . && npm run test:unit && npm run build:web:no-tex`.
2. Open a PR and wait for CI (builds with the LaTeX engine too).
3. Android: the "Build Android APK" workflow checks every pull request on a virtual phone and publishes `fizzbox.apk` as a release on main.
4. Deploy: GitHub Pages via the hand-started "Deploy to GitHub Pages" workflow (only after the owner says yes to publishing).
