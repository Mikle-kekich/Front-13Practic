const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const webpush = require('web-push');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

const io = new Server(server, { cors: { origin: '*' } });

// Твои правильные сгенерированные ключи
const publicVapidKey = 'BMRhxb6wtNUXBkcDNE_B4HXL27ORrz4gBnLXNbg7hQY7ncO2kh868fGutf7HlQO4dq5MFtiF7CAZWPCkkWNh6ms';
const privateVapidKey = 'WBsU9REMiJSYcCHptx-_wGgUPLl2r43mMLBx4A1rJBM';

webpush.setVapidDetails('mailto:test@example.com', publicVapidKey, privateVapidKey);

let subscriptions = [];
const activeTimers = {};

// Эндпоинты подписки
app.post('/subscribe', (req, res) => {
    subscriptions.push(req.body);
    res.status(201).json({});
});

app.post('/unsubscribe', (req, res) => {
    const subscription = req.body;
    subscriptions = subscriptions.filter(sub => sub.endpoint !== subscription.endpoint);
    res.status(200).json({});
});

// Функция планирования уведомления
function schedulePush(id, text, targetTimestamp) {
    const delay = targetTimestamp - Date.now();
    if (delay > 0) {
        if (activeTimers[id]) clearTimeout(activeTimers[id]); // Очищаем старый таймер

        activeTimers[id] = setTimeout(() => {
            const payload = JSON.stringify({ 
                title: '⏰ Напоминание', 
                body: text,
                data: { id: id, text: text }, // Скрытые данные для воркера
                actions: [
                    { action: 'snooze', title: 'Отложить на 5 минут' }
                ]
            });

            subscriptions.forEach(sub => {
                webpush.sendNotification(sub, payload).catch(err => console.error('Ошибка Push:', err));
            });

            delete activeTimers[id];
        }, delay);
        console.log(`Напоминание "${text}" сработает через ${Math.round(delay / 1000)} сек.`);
    }
}

// Эндпоинт для кнопки "Отложить"
app.post('/snooze', (req, res) => {
    const { id, text } = req.body;
    const snoozeTime = Date.now() + (5 * 60 * 1000); // +5 минут
    schedulePush(id, text, snoozeTime);
    res.status(200).json({ message: 'Напоминание отложено' });
});

// Сокеты
io.on('connection', (socket) => {
    socket.on('newTask', (note) => {
        io.emit('taskAdded', note.text); // Рассылаем всем клиентам текст
        if (note.reminder) {
            schedulePush(note.id, note.text, note.reminder); // Планируем таймер
        }
    });
});

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`Сервер запущен на http://localhost:${PORT}`);
});