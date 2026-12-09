// Minimal service worker so the app can be installed. It does not cache anything:
// your data always comes straight from the local Study Compass server.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
