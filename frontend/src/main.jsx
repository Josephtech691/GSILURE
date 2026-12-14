import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { NotifProvider } from './contexts/NotifContext';
import ErrorBoundary from './components/ErrorBoundary';
import { initErrorReporter } from './lib/errorReporter';
import './index.css';

initErrorReporter();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <NotifProvider>
            <App />
          </NotifProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);

/**
 * Aucun cache applicatif : on nettoie ce que d'anciennes versions ont pu laisser
 * (service workers, caches du navigateur, file d'attente hors ligne).
 * Seule la session (jeton de connexion) reste enregistrée jusqu'à la déconnexion.
 */
(async () => {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (window.caches) {
      const noms = await caches.keys();
      await Promise.all(noms.map((n) => caches.delete(n)));
    }
    if (window.indexedDB) indexedDB.deleteDatabase('poissonnerie_offline');
  } catch { /* le nettoyage ne doit jamais bloquer l'application */ }
})();
