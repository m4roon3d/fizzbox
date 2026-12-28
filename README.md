# fizzbox.

Free, private tools for images, PDFs, data, code, text, design, files, media, business, security and social posts. All 561 tools run right in your browser: nothing is uploaded, and there are no accounts, ads or tracking.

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

## Engines and AI models

Some tools use large engines that load the first time the tool is used, then stay on the device:

- **SQL on Files** uses DuckDB (WebAssembly, core build, about 8 MB to download). It never fetches DuckDB extensions: JSON, Excel and Parquet files are read by fizzbox. and handed to DuckDB as Arrow tables.
- **Text from Scans** uses Tesseract with English, Hindi, Kannada, Tamil and Telugu (about 10 MB).
- **Smart Background Remover** (ormbg, about 44 MB) and **Speech to Text** (Whisper base, about 80 MB) run with ONNX Runtime Web in a background worker.

`npm run build:web` copies the engines from `node_modules` into `public/engines/` (`scripts/stage-engines.mjs`). The service worker caches them on first use in a cache that survives app updates. The AI models are published with the site: the Pages deploy runs `scripts/stage-models.mjs dist-web/models`, which downloads them from Hugging Face. The Android app downloads them from the published site the first time a tool needs them. For local work, `npm run stage:models` puts them in `public/models/`.

The tax and GST rules in `src/engines/india-tax.ts` say which year they apply to (tax year 2026-27, GST rates from 22 Sep 2025). Update them after each Budget.

## Publishing

The **Deploy to GitHub Pages** workflow only runs when started by hand from the Actions tab.

## Android app

`android/` wraps the same web app with [Capacitor](https://capacitorjs.com). Every file is packed inside the APK, so the app works fully offline.

- `npm run build:app` builds the web app, prepares `dist-app/` (`scripts/prepare-app.mjs` drops the service worker and keeps pages clear of the status bar) and copies it into `android/`.
- Files that tools make are saved through Android's own "Save to" screen (`src/native/app-bridge.ts` and `FileSaverPlugin.java`), so the app needs no storage permission. Camera and microphone are asked for only by the tools that use them.
- **Share to fizzbox.**: files and text shared from other apps open the tool picker (`ShareTargetPlugin.java`, `src/native/share-target.ts`). The installed web app does the same through the Web Share Target in `manifest.webmanifest`.
- The **Build Android APK** workflow builds the app on every pull request and opens every page on a virtual phone in airplane mode. On `main` it also publishes `fizzbox.apk` as a GitHub release.

### Signing key

Until the permanent key is set up, builds are signed with the test key in `android/app/test-signing.keystore`, which is public and only for testing. To switch to your own key, once:

1. On a computer with Java (Android Studio includes it), run this and choose a password:
   ```
   keytool -genkeypair -keystore fizzbox.jks -storetype PKCS12 -alias fizzbox -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=fizzbox"
   ```
2. Copy the key as text. In PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("fizzbox.jks")) | Set-Clipboard`. On a Mac: `base64 -i fizzbox.jks | pbcopy`.
3. In the repo on GitHub, open **Settings > Secrets and variables > Actions** and add `FIZZBOX_KEYSTORE_B64` (the copied text) and `FIZZBOX_KEY_PASSWORD` (your password).
4. Run **Actions > Build Android APK > Run workflow**. Uninstall the test-key app once, then install the new build. Later builds install over it.

Keep `fizzbox.jks` and its password somewhere safe. Without them, no update can install over the app.

## iPhone app (later)

The web code, the Capacitor setup (`capacitor.config.json`, app id `io.github.m4roon3d.fizzbox`) and `src/native/app-bridge.ts` are shared, so the iPhone app is mostly a new `ios/` folder:

1. `npm install @capacitor/ios@<same version as @capacitor/android>`, then `npx cap add ios` and `npm run build:web && node scripts/prepare-app.mjs && npx cap sync ios`.
2. Add a small Swift `FileSaver` plugin with the same `save({ data, filename, mimeType })` method, showing the iOS "Save to Files" sheet.
3. Building needs a Mac with Xcode, either your own or a macOS runner on GitHub Actions.
4. Installing on an iPhone needs a paid Apple Developer account for signing, and TestFlight or the App Store to share it with others.

## Checks

- **CI**: tool catalog, all 22 languages, type check, unit tests and the full build.
- **Browser check**: builds the site with the models, then opens every newer tool at phone and desktop sizes in Chrome, uses each one, and checks they work offline (`tests/e2e/`).

## Credits

Newer tools use DuckDB-Wasm (MIT), Apache Arrow (Apache-2.0), hyparquet (MIT), Mermaid (MIT), tesseract.js (Apache-2.0), Transformers.js (Apache-2.0), ONNX Runtime Web (MIT), docx (MIT), the ormbg (Apache-2.0) and Whisper base (MIT) models, and heic-to, which bundles libheif (LGPL-3.0) as a separate file loaded only by HEIC to JPG.

fizzbox. is built on [ToolBox](https://github.com/jellykitsite/jellykitsite.github.io) by Vishal Arora, used under the MIT licence. It is an independent project, with its own name and design, and has no link to any other toolbox site. See [LICENSE](./LICENSE).

Tool and category icons come from [Lucide](https://lucide.dev), used under the ISC licence.
