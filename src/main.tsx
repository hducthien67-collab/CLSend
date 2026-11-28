import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

const SW_RELOAD_GUARD_KEY = 'clsend_sw_auto_reload_at';

function triggerDebouncedAppReload() {
  if (typeof window === 'undefined') return;
  try {
    const last = Number(sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || 0);
    if (Date.now() - last < 8000) return;
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
  } catch {}
  window.location.reload();
}

if (typeof window !== 'undefined') {
  // Recover automatically if an older cached index.html requests a deleted hashed chunk after a new deploy
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerDebouncedAppReload();
  });

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let controllerReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || controllerReloaded) return;
      controllerReloaded = true;
      triggerDebouncedAppReload();
    });
  }
}

// Register PWA service worker immediately and check for fresh deployments on load, focus, and interval
registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    const checkForUpdate = () => {
      registration.update().catch(() => {});
    };
    checkForUpdate();
    window.addEventListener('focus', checkForUpdate);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    });
    window.setInterval(checkForUpdate, 60 * 1000);
  },
  onNeedRefresh() {
    console.info('PWA content refreshed');
  },
  onOfflineReady() {
    console.info('PWA ready for offline operation');
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

