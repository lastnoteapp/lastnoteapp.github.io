/**
 * Opens the app with no network.
 *
 * The notes are in IndexedDB already; this keeps the program itself. The build
 * fills in the two values below: every file of this version, and its name.
 *
 * A new version waits until every tab of the old one is closed. Taking over at
 * once would throw away files that an open tab has yet to ask for.
 */
const VERSION = 'fd37f0fcf982';
const FILES = ["/","/manifest.webmanifest","/icons/apple-touch-icon.png","/icons/favicon-32.png","/icons/icon-192.png","/icons/icon-512.png","/icons/icon-maskable-512.png","/assets/index-DV83apOv.css","/assets/index-DnFcxjit.js","/assets/RichTextEditor-BJr6eo-k.js","/assets/MarkdownElement-BJp-Zm-C.js","/assets/links-jbRa0nVk.js"];
const CACHE = `lastnote-${VERSION}`;

// Past what the browser itself still has: that may be the page of the version before, which asks for files that are gone.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  const old = (names) => names.filter((name) => name.startsWith('lastnote-') && name !== CACHE);
  event.waitUntil(caches.keys().then((names) => Promise.all(old(names).map((name) => caches.delete(name)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Everything to do with sync goes to the network, or fails there: the app
  // knows what to do offline, and an old answer would be a wrong one.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const path = request.mode === 'navigate' ? '/' : url.pathname;
  event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(path)) ?? fetch(request)));
});
