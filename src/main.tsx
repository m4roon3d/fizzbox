import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/noto-sans';
import './styles/tokens.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { bootPreferences } from './state/preferences';
import { isExtensionRuntime, resolveAssetUrl } from './utils/assets';
import { installNativeBridge, isNativeApp } from './native/app-bridge';
import { installShareTarget } from './native/share-target';
import { collectWebShare } from './state/shared-files';

bootPreferences();
installNativeBridge();
installShareTarget();
void collectWebShare();

if (
  import.meta.env.PROD &&
  !isExtensionRuntime() &&
  !isNativeApp() &&
  typeof __BUILD_TARGET__ !== 'undefined' &&
  __BUILD_TARGET__ === 'web' &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(resolveAssetUrl('sw.js')).catch(() => {
      // Service worker registration is best-effort
    });
  });
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
