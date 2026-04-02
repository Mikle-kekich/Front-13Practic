const contentDiv = document.getElementById('app-content');
const publicVapidKey = 'BMRhxb6wtNUXBkcDNE_B4HXL27ORrz4gBnLXNbg7hQY7ncO2kh868fGutf7HlQO4dq5MFtiF7CAZWPCkkWNh6ms';

// Инициализация Socket.IO
const socket = io('http://localhost:3000');
socket.on('taskAdded', (taskText) => {
    alert(`Событие от сервера: добавлена задача "${taskText}"`);
});

// Утилита для ключей
function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

// Роутинг SPA
async function loadPage(page) {
    try {
        const response = await fetch(`./content/${page}.html`);
        if (!response.ok) throw new Error('Страница не найдена');
        contentDiv.innerHTML = await response.text();
        if (page === 'home') initNotes(); // Запускаем логику только на главной
    } catch (err) {
        contentDiv.innerHTML = '<h1>Ошибка загрузки страницы</h1>';
    }
}

// Главная логика
function initNotes() {
    const form = document.getElementById('note-form');
    const input = document.getElementById('note-input');
    const reminderInput = document.getElementById('note-reminder');
    const list = document.getElementById('notes-list');
    const btnSubscribe = document.getElementById('btn-subscribe');
    const btnUnsubscribe = document.getElementById('btn-unsubscribe');

    // === Заметки ===
    function loadNotes() {
        const notes = JSON.parse(localStorage.getItem('notes') || '[]');
        list.innerHTML = notes.map(note => {
            if (typeof note === 'string') return `<li>${note}</li>`; // Защита от старых данных
            const timeStr = note.reminder ? new Date(note.reminder).toLocaleString() : 'Без напоминания';
            return `<li><b>${note.text}</b> <br><small style="color: gray;">⏰ ${timeStr}</small></li>`;
        }).join('');
    }

    function addNote(noteObj) {
        const notes = JSON.parse(localStorage.getItem('notes') || '[]');
        notes.push(noteObj);
        localStorage.setItem('notes', JSON.stringify(notes));
        loadNotes();
        socket.emit('newTask', noteObj); // Отправляем объект на сервер
    }

    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const text = input.value.trim();
            const reminderTime = reminderInput.value ? new Date(reminderInput.value).getTime() : null;

            if (text) {
                addNote({ id: Date.now().toString(), text: text, reminder: reminderTime });
                input.value = '';
                reminderInput.value = '';
            }
        });
    }
    loadNotes();

    // === Push-уведомления ===
    async function updateBtnState() {
        if (!('serviceWorker' in navigator)) return;
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
            btnSubscribe.style.display = 'none';
            btnUnsubscribe.style.display = 'inline-block';
        } else {
            btnSubscribe.style.display = 'inline-block';
            btnUnsubscribe.style.display = 'none';
        }
    }

    async function subscribeToPush() {
        const reg = await navigator.serviceWorker.ready;
        try {
            const existingSub = await reg.pushManager.getSubscription();
            if (existingSub) await existingSub.unsubscribe(); // Удаляем старую подписку

            const subscription = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(publicVapidKey)
            });
            await fetch('http://localhost:3000/subscribe', {
                method: 'POST',
                body: JSON.stringify(subscription),
                headers: { 'Content-Type': 'application/json' }
            });
            updateBtnState();
        } catch (err) { console.error('Ошибка подписки:', err); }
    }

    async function unsubscribeFromPush() {
        const reg = await navigator.serviceWorker.ready;
        const subscription = await reg.pushManager.getSubscription();
        if (subscription) {
            await subscription.unsubscribe();
            await fetch('http://localhost:3000/unsubscribe', {
                method: 'POST',
                body: JSON.stringify(subscription),
                headers: { 'Content-Type': 'application/json' }
            });
            updateBtnState();
        }
    }

    if (btnSubscribe) btnSubscribe.addEventListener('click', subscribeToPush);
    if (btnUnsubscribe) btnUnsubscribe.addEventListener('click', unsubscribeFromPush);
    updateBtnState();
}

// Навигация
document.querySelectorAll('nav a').forEach(link => {
    link.addEventListener('click', (e) => loadPage(e.target.getAttribute('data-page')));
});

loadPage('home'); // Загружаем главную при старте

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
}