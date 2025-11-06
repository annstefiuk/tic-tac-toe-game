const socket = io();

// Состояние игры
let gameState = {
    roomId: null,
    playerSymbol: null,
    currentPlayer: 'X',
    board: Array(9).fill(null),
    isGameActive: false
};

// Элементы DOM
const menuScreen = document.getElementById('menuScreen');
const waitingScreen = document.getElementById('waitingScreen');
const gameScreen = document.getElementById('gameScreen');
const resultModal = document.getElementById('resultModal');
const notification = document.getElementById('notification');

const createRoomBtn = document.getElementById('createRoomBtn');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const roomIdInput = document.getElementById('roomIdInput');
const roomCodeDisplay = document.getElementById('roomCodeDisplay');
const copyCodeBtn = document.getElementById('copyCodeBtn');

const gameBoard = document.getElementById('gameBoard');
const cells = document.querySelectorAll('.cell');
const currentPlayerSymbol = document.getElementById('currentPlayerSymbol');
const playerXInfo = document.getElementById('playerXInfo');
const playerOInfo = document.getElementById('playerOInfo');

const restartBtn = document.getElementById('restartBtn');
const leaveBtn = document.getElementById('leaveBtn');
const playAgainBtn = document.getElementById('playAgainBtn');
const exitBtn = document.getElementById('exitBtn');

const resultTitle = document.getElementById('resultTitle');
const resultMessage = document.getElementById('resultMessage');

// Переключение экранов
function showScreen(screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    screen.classList.add('active');
}

// Показать уведомление
function showNotification(message, type = 'error') {
    notification.textContent = message;
    notification.className = `notification ${type} show`;
    setTimeout(() => {
        notification.classList.remove('show');
    }, 3000);
}

// Обновление индикатора хода
function updateTurnIndicator() {
    currentPlayerSymbol.textContent = gameState.currentPlayer === 'X' ? '✕' : '○';
    currentPlayerSymbol.style.color = gameState.currentPlayer === 'X' ? '#3b82f6' : '#ec4899';

    // Подсветка активного игрока
    if (gameState.currentPlayer === 'X') {
        playerXInfo.classList.add('active');
        playerOInfo.classList.remove('active');
    } else {
        playerOInfo.classList.add('active');
        playerXInfo.classList.remove('active');
    }
}

// Обновление доски
function updateBoard(board, lastMove = null) {
    cells.forEach((cell, index) => {
        const value = board[index];
        cell.textContent = '';
        cell.classList.remove('x', 'o', 'filled');

        if (value === 'X') {
            cell.textContent = '✕';
            cell.classList.add('x', 'filled');
        } else if (value === 'O') {
            cell.textContent = '○';
            cell.classList.add('o', 'filled');
        }

        // Подсветка последнего хода
        if (index === lastMove) {
            cell.style.animation = 'none';
            setTimeout(() => {
                cell.style.animation = '';
            }, 10);
        }
    });
}

// Обработка клика по клетке
function handleCellClick(e) {
    if (!gameState.isGameActive) return;

    const cellIndex = parseInt(e.target.dataset.index);

    if (gameState.board[cellIndex] !== null) {
        showNotification('Эта клетка уже занята!', 'error');
        return;
    }

    if (gameState.playerSymbol !== gameState.currentPlayer) {
        showNotification('Сейчас не ваш ход!', 'error');
        return;
    }

    socket.emit('makeMove', {
        roomId: gameState.roomId,
        cellIndex: cellIndex
    });
}

// События сокета

// Создание комнаты
socket.on('roomCreated', (data) => {
    gameState.roomId = data.roomId;
    gameState.playerSymbol = data.symbol;
    roomCodeDisplay.textContent = data.roomId;
    showScreen(waitingScreen);
    showNotification('Комната создана! Ожидайте второго игрока...', 'success');
});

// Присоединение к комнате
socket.on('roomJoined', (data) => {
    gameState.roomId = data.roomId;
    gameState.playerSymbol = data.symbol;
    showNotification('Вы присоединились к комнате!', 'success');
});

// Начало игры
socket.on('gameStart', (data) => {
    gameState.board = data.board;
    gameState.currentPlayer = data.currentPlayer;
    gameState.isGameActive = true;

    updateBoard(gameState.board);
    updateTurnIndicator();
    showScreen(gameScreen);
    showNotification('Игра началась! Удачи!', 'success');
});

// Ход сделан
socket.on('moveMade', (data) => {
    gameState.board = data.board;
    gameState.currentPlayer = data.currentPlayer;

    updateBoard(gameState.board, data.lastMove);
    updateTurnIndicator();
});

// Конец игры
socket.on('gameOver', (data) => {
    gameState.board = data.board;
    gameState.isGameActive = false;

    updateBoard(gameState.board);

    // Подсветка выигрышной комбинации
    if (data.pattern) {
        data.pattern.forEach(index => {
            cells[index].classList.add('winner');
        });
    }

    // Показать результат
    setTimeout(() => {
        if (data.winner === 'draw') {
            resultTitle.textContent = '🤝 Ничья!';
            resultMessage.textContent = 'Отличная игра! Попробуете еще раз?';
        } else if (data.winner === gameState.playerSymbol) {
            resultTitle.textContent = '🎉 Вы победили!';
            resultMessage.textContent = 'Поздравляем с победой!';
        } else {
            resultTitle.textContent = '😔 Вы проиграли';
            resultMessage.textContent = 'Не расстраивайтесь, попробуйте еще раз!';
        }
        resultModal.classList.add('active');
    }, 1000);
});

// Перезапуск игры
socket.on('gameRestart', (data) => {
    gameState.board = data.board;
    gameState.currentPlayer = data.currentPlayer;
    gameState.isGameActive = true;

    cells.forEach(cell => cell.classList.remove('winner'));
    updateBoard(gameState.board);
    updateTurnIndicator();
    resultModal.classList.remove('active');
    showNotification('Новая игра началась!', 'success');
});

// Отключение игрока
socket.on('playerDisconnected', () => {
    gameState.isGameActive = false;
    showNotification('Второй игрок отключился. Возвращаемся в меню...', 'error');
    setTimeout(() => {
        resetGame();
        showScreen(menuScreen);
    }, 2000);
});

// Ошибка
socket.on('error', (message) => {
    showNotification(message, 'error');
});

// Обработчики событий кнопок

createRoomBtn.addEventListener('click', () => {
    socket.emit('createRoom');
});

joinRoomBtn.addEventListener('click', () => {
    const roomId = roomIdInput.value.trim().toUpperCase();
    if (roomId.length !== 6) {
        showNotification('Код комнаты должен содержать 6 символов', 'error');
        return;
    }
    socket.emit('joinRoom', roomId);
});

roomIdInput.addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase();
});

roomIdInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        joinRoomBtn.click();
    }
});

copyCodeBtn.addEventListener('click', () => {
    const code = roomCodeDisplay.textContent;
    navigator.clipboard.writeText(code).then(() => {
        showNotification('Код скопирован в буфер обмена!', 'success');
    }).catch(() => {
        showNotification('Не удалось скопировать код', 'error');
    });
});

cells.forEach(cell => {
    cell.addEventListener('click', handleCellClick);
});

restartBtn.addEventListener('click', () => {
    socket.emit('restartGame', gameState.roomId);
});

leaveBtn.addEventListener('click', () => {
    resetGame();
    showScreen(menuScreen);
});

playAgainBtn.addEventListener('click', () => {
    socket.emit('restartGame', gameState.roomId);
});

exitBtn.addEventListener('click', () => {
    resultModal.classList.remove('active');
    resetGame();
    showScreen(menuScreen);
});

// Сброс игры
function resetGame() {
    gameState = {
        roomId: null,
        playerSymbol: null,
        currentPlayer: 'X',
        board: Array(9).fill(null),
        isGameActive: false
    };

    cells.forEach(cell => {
        cell.textContent = '';
        cell.classList.remove('x', 'o', 'filled', 'winner');
    });

    roomIdInput.value = '';
    resultModal.classList.remove('active');
}

// Предотвращение перезагрузки страницы при отключении
window.addEventListener('beforeunload', (e) => {
    if (gameState.isGameActive) {
        e.preventDefault();
        e.returnValue = '';
    }
});
