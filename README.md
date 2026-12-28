# fizzbox.

Free, private tools for images, PDFs, data, code, text, design, files, media, business, security and social posts. All 549 tools run right in your browser: nothing is uploaded, and there are no accounts, ads or tracking.

- Works on Mac, Windows, Linux, Android and iPhone in any modern browser.
- Install it from the browser menu (Install app / Add to Home Screen) and it opens like an app, even offline.
- 22 languages, light and dark themes, favourites and recents.

## Run it

```bash
npm ci
npm run dev            # local dev server
npm run test:unit      # unit tests
npm run build:web      # production build into dist-web/
```

`npm run build:web` downloads the offline LaTeX engine from packages.siglum.org. Where that host can't be reached, `npm run build:web:no-tex` builds everything except the LaTeX editor.

## How it's built

React, TypeScript, Vite and Tailwind. Pages use hash links (`#/tools/json-formatter/`), so the build in `dist-web/` works from any folder or host. `scripts/build-pwa.mjs` adds the offline service worker.

```text
src/components/   app shell, pages, dialogs
src/engines/      the processing code behind each tool (all in-browser)
src/tools/        tool screens, grouped by category
src/i18n/         translations for 22 languages
specs/            tool catalog
```

## Publishing

The **Deploy to GitHub Pages** workflow only runs when started by hand from the Actions tab.

## Credits

fizzbox. is built on [ToolBox](https://github.com/jellykitsite/jellykitsite.github.io) by Vishal Arora, used under the MIT licence. It is an independent project, with its own name and design, and has no link to any other toolbox site. See [LICENSE](./LICENSE).
