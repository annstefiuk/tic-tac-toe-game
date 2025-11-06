const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Раздача статических файлов
app.use(express.static('public'));

// Хранилище игровых комнат
const rooms = new Map();

// Генерация случайного ID комнаты
function generateRoomId() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Проверка победителя
function checkWinner(board) {
    const winPatterns = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8], // горизонтали
        [0, 3, 6], [1, 4, 7], [2, 5, 8], // вертикали
        [0, 4, 8], [2, 4, 6]             // диагонали
    ];

    for (let pattern of winPatterns) {
        const [a, b, c] = pattern;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return { winner: board[a], pattern };
        }
    }

    // Проверка на ничью
    if (board.every(cell => cell !== null)) {
        return { winner: 'draw', pattern: null };
    }

    return null;
}

io.on('connection', (socket) => {
    console.log(`Игрок подключился: ${socket.id}`);

    // Создание новой комнаты
    socket.on('createRoom', () => {
        const roomId = generateRoomId();
        const room = {
            id: roomId,
            players: [socket.id],
            board: Array(9).fill(null),
            currentPlayer: 'X',
            playerSymbols: { [socket.id]: 'X' }
        };
        rooms.set(roomId, room);
        socket.join(roomId);
        socket.emit('roomCreated', { roomId, symbol: 'X' });
        console.log(`Комната создана: ${roomId}`);
    });

    // Присоединение к комнате
    socket.on('joinRoom', (roomId) => {
        const room = rooms.get(roomId);

        if (!room) {
            socket.emit('error', 'Комната не найдена');
            return;
        }

        if (room.players.length >= 2) {
            socket.emit('error', 'Комната полная');
            return;
        }

        room.players.push(socket.id);
        room.playerSymbols[socket.id] = 'O';
        socket.join(roomId);
        socket.emit('roomJoined', { roomId, symbol: 'O' });

        // Отправить обоим игрокам что игра началась
        io.to(roomId).emit('gameStart', {
            board: room.board,
            currentPlayer: room.currentPlayer
        });

        console.log(`Игрок присоединился к комнате: ${roomId}`);
    });

    // Ход игрока
    socket.on('makeMove', ({ roomId, cellIndex }) => {
        const room = rooms.get(roomId);

        if (!room) {
            socket.emit('error', 'Комната не найдена');
            return;
        }

        const playerSymbol = room.playerSymbols[socket.id];

        // Проверка: игрок в комнате и его очередь
        if (!playerSymbol || playerSymbol !== room.currentPlayer) {
            socket.emit('error', 'Не ваша очередь');
            return;
        }

        // Проверка: клетка свободна
        if (room.board[cellIndex] !== null) {
            socket.emit('error', 'Клетка занята');
            return;
        }

        // Сделать ход
        room.board[cellIndex] = playerSymbol;

        // Проверить победителя
        const result = checkWinner(room.board);

        if (result) {
            io.to(roomId).emit('gameOver', {
                board: room.board,
                winner: result.winner,
                pattern: result.pattern
            });
        } else {
            // Сменить игрока
            room.currentPlayer = room.currentPlayer === 'X' ? 'O' : 'X';
            io.to(roomId).emit('moveMade', {
                board: room.board,
                currentPlayer: room.currentPlayer,
                lastMove: cellIndex
            });
        }
    });

    // Перезапуск игры
    socket.on('restartGame', (roomId) => {
        const room = rooms.get(roomId);

        if (!room) {
            return;
        }

        room.board = Array(9).fill(null);
        room.currentPlayer = 'X';

        io.to(roomId).emit('gameRestart', {
            board: room.board,
            currentPlayer: room.currentPlayer
        });
    });

    // Отключение игрока
    socket.on('disconnect', () => {
        console.log(`Игрок отключился: ${socket.id}`);

        // Найти и очистить комнату
        for (let [roomId, room] of rooms.entries()) {
            if (room.players.includes(socket.id)) {
                io.to(roomId).emit('playerDisconnected');
                rooms.delete(roomId);
                console.log(`Комната удалена: ${roomId}`);
            }
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Сервер запущен на порту ${PORT}`);
});
