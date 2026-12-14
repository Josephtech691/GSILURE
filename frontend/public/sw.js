/*
 * Le site n'utilise plus de service worker ni de cache hors ligne.
 * Ce fichier sert uniquement à NETTOYER les navigateurs qui avaient encore l'ancien
 * service worker : il supprime tous les caches, se désinscrit, puis recharge la page.
 * Il n'intercepte aucune requête (pas de gestionnaire « fetch »).
 */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const noms = await caches.keys();
      await Promise.all(noms.map((n) => caches.delete(n)));
    } catch (e) { /* ignoré */ }
    try { await self.registration.unregister(); } catch (e) { /* ignoré */ }
    try {
      const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      fenetres.forEach((f) => { try { f.navigate(f.url); } catch (e) { /* ignoré */ } });
    } catch (e) { /* ignoré */ }
  })());
});
