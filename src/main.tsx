import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const PRELOAD_RELOAD_KEY = 'zis_preload_reload_at';
const PRELOAD_RELOAD_WINDOW_MS = 30_000;

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const now = Date.now();
    const lastReloadRaw = window.sessionStorage.getItem(PRELOAD_RELOAD_KEY);
    const lastReload = lastReloadRaw ? Number(lastReloadRaw) : 0;
    if (!Number.isFinite(lastReload) || now - lastReload > PRELOAD_RELOAD_WINDOW_MS) {
      window.sessionStorage.setItem(PRELOAD_RELOAD_KEY, String(now));
      window.location.reload();
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
