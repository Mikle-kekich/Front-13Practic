const STATIC_CACHE = 'app-shell-v5';
const DYNAMIC_CACHE = 'dynamic-content-v4';

const STATIC_ASSETS = [
    './',
    './index.html',
    './app.js',
    './manifest.json',
    './icons/chicken.png',
    './icons/duck.png',
    './icons/fish.png',
    'https://unpkg.com/chota@latest'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(STATIC_CACHE).then(cache => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => Promise.all(
            keys.filter(key => key !== STATIC_CACHE && key !== DYNAMIC_CACHE).map(key => caches.delete(key))
        ))
    );
});

self.addEventListener('fetch', event => {
    // Игнорируем POST и запросы к API/Сокетам
    if (event.request.method !== 'GET' || event.request.url.includes(':3000')) return;

    const url = new URL(event.request.url);

    if (url.pathname.includes('/content/')) {
        // Network First
        event.respondWith(fetch(event.request).then(res => {
            return caches.open(DYNAMIC_CACHE).then(cache => { cache.put(event.request, res.clone()); return res; });
        }).catch(() => caches.match(event.request)));
    } else {
        // Cache First
        event.respondWith(caches.match(event.request).then(cached => {
            return cached || fetch(event.request).then(res => {
                return caches.open(DYNAMIC_CACHE).then(cache => { cache.put(event.request, res.clone()); return res; });
            });
        }));
    }
});

// === Обработка Push-уведомлений ===
self.addEventListener('push', event => {
    let data = { title: 'Напоминание', body: 'У вас новая задача', data: {}, actions: [] };
    if (event.data) data = event.data.json();

    event.waitUntil(
        self.registration.showNotification(data.title, {
            body: data.body,
            icon: './icons/chicken.png',
            vibrate: [200, 100, 200],
            data: data.data,
            actions: data.actions
        })
    );
});

// === Обработка клика по кнопке "Отложить" ===
self.addEventListener('notificationclick', event => {
    event.notification.close();

    if (event.action === 'snooze') {
        const noteData = event.notification.data;
        event.waitUntil(
            fetch('http://localhost:3000/snooze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: noteData.id, text: noteData.text })
            })
        );
    } else {
        event.waitUntil(clients.openWindow('/'));
    }
});