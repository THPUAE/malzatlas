import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { StoreProvider } from './store';
import { isArtifact } from './services/platform';

createRoot(document.getElementById('root')!).render(<StrictMode><StoreProvider><App /></StoreProvider></StrictMode>);

// Service Worker nur in der eigenständigen Webapp (im Claude-Artifact nicht erlaubt).
if (!isArtifact && 'serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:' || (!isArtifact && 'serviceWorker' in navigator && import.meta.env.PROD && location.hostname === 'localhost')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => undefined); });
}
