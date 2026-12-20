// The old Brainshelf app's worker, replaced by one that removes itself: it clears the cached game and
// reloads open pages, so they show the "moved" page instead of a game whose server is gone.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.map((key) => caches.delete(key)))
    await self.registration.unregister()
    const windows = await self.clients.matchAll({ type: 'window' })
    windows.forEach((w) => w.navigate(w.url))
  })())
})
