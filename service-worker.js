/**
 * Opens the app with no network, and brings the next version of it.
 *
 * The notes are in IndexedDB already; this keeps the program itself. The build
 * fills in the two values below: the name of this version, and every file of it
 * with what has to be in it.
 *
 * A new version takes over as soon as all of it is here. That changes nothing
 * for a tab that is open: it goes on with its own files, which are kept for as
 * long as it is. When to load the new one is up to each tab, see `src/refresh`.
 */
const VERSION = '57c29a94a5f6';
const FILES = {"/":"sha256-bFCXAkyY2Y37PDKxjAnnTr7O1aHOFeKAmqTSk6UMSuQ=","/assets/AdminPages-BYUyna7j.js":"sha256-SaWJOzoSoH8SxwgFO1ckpUeU5C+vM8kKAVBFtB9QLCQ=","/assets/MarkdownElement-tHBeClrf.js":"sha256-bYVJii7GB3/yQvwVBm9aHRjHAwGk9yGE+03KQ0d7qEo=","/assets/RichTextEditor-BbSBQ9Fd.js":"sha256-PG971sjf9Ulh9Qs4h4kkOE/lNsLLjWCgi/8e9bG400E=","/assets/index-B4oFfOjr.js":"sha256-Fd7mNok0VCOJO3a/hnNpnXLVRN+2Gj5PxkwUUJyUmTo=","/assets/index-CeXjgzou.css":"sha256-K3hfwlR+zCXcsN2Kum55SVd2DQzJHCiSokYPq+tK0g0=","/assets/links-jbRa0nVk.js":"sha256-YtE3ivnyOCB8shL+SIMSop1AQeZe4KoEjBZynAaGun4=","/icons/apple-touch-icon.png":"sha256-OpGk0DDCySIkBU7ID3rz8i8Y5N2f7S8jlTjhU+R0lKk=","/icons/favicon-32.png":"sha256-dbLkaPutDLpXNR4UgfiuLdh5QJ/mzdbr+n748lmvJm4=","/icons/icon-192.png":"sha256-jFWS/fuc/MorfoKEHYhPURYNkvoqib4L5e2ljtS4w3E=","/icons/icon-512.png":"sha256-4Rog9+EZrO/qNGyw8y7LpRE9xknyVqSpy99Wn+JTCfs=","/icons/icon-maskable-512.png":"sha256-ZvnqtkQJtsdMIxFpUdh35bEi3hRbVmhSYbM2Qr73Bf8=","/manifest.webmanifest":"sha256-PJkhcQPfgLpbWtGb7rp8WksJEMKSFvw0B0bPKDOEwrM="};
const CACHE = `lastnote-${VERSION}`;
/** For a tab to say which version it is. One that is asleep says nothing. */
const ANSWER_MS = 3000;

// Past what the browser itself still has, and only what belongs to this version. If one file is wrong or
// missing, as it is while a version is being published, there is no new version yet.
self.addEventListener('install', (event) => {
  const files = Object.entries(FILES).map(([file, integrity]) => new Request(file, { cache: 'reload', integrity }));
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(files))
      .then(() => self.skipWaiting()),
  );
});

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('activate', (event) => {
  const tell = async () => {
    await self.clients.claim();
    for (const client of await windows()) client.postMessage({ version: VERSION });
  };
  event.waitUntil(tell());
});

self.addEventListener('message', (event) => {
  if (event.data === 'version?') event.source.postMessage({ version: VERSION });
  if (event.data === 'tidy') event.waitUntil(tidy());
});

// A browser that gets something and shows nothing takes the permission away, so there is always something to show.
self.addEventListener('push', (event) => {
  const { title, body, tag, open } = messageIn(event.data);
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: '/icons/icon-192.png', data: { open } }));
});

function messageIn(data) {
  try {
    return { title: 'LastNote', ...data.json() };
  } catch {
    return { title: 'LastNote' };
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const wanted = event.notification.data?.open ?? '';
  const show = async () => {
    const [open] = await windows();
    if (open === undefined) return self.clients.openWindow(`/${wanted}`);
    // First, as the browser may refuse to bring it to the front.
    if (wanted !== '') open.postMessage({ wanted });
    return open.focus();
  };
  event.waitUntil(show());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Everything to do with sync goes to the network, or fails there: the app
  // knows what to do offline, and an old answer would be a wrong one.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(answer(request, request.mode === 'navigate' ? '/' : url.pathname));
});

async function answer(request, path) {
  const own = await (await caches.open(CACHE)).match(path);
  if (own !== undefined) return own;
  // A tab of the version before asks for what only that one had.
  const older = path === '/' ? undefined : await caches.match(path);
  return older ?? fetch(request);
}

const versionOf = (client) =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => resolve(data);
    setTimeout(() => resolve(null), ANSWER_MS);
    client.postMessage('version?', [port2]);
  });

/** Throw away the versions that no tab is on. If one does not say, it may be on any of them. */
async function tidy() {
  const names = (await caches.keys()).filter((name) => name.startsWith('lastnote-') && name !== CACHE);
  const isLast = () => {
    const { installing, waiting } = self.registration;
    return installing === null && waiting === null && self.serviceWorker?.state !== 'redundant';
  };
  if (names.length === 0 || !isLast()) return;
  const inUse = await Promise.all((await windows()).map(versionOf));
  if (inUse.includes(null) || !isLast()) return;
  await Promise.all(names.filter((name) => !inUse.includes(name.slice('lastnote-'.length))).map((name) => caches.delete(name)));
}
