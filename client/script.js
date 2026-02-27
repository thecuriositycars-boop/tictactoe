let socket = null;

// --- DOM Elements ---
const screens = {
    menu: document.getElementById('menuScreen'),
    waiting: document.getElementById('waitingScreen'),
    game: document.getElementById('gameScreen'),
    auth: document.getElementById('authScreen'),
    leaderboard: document.getElementById('leaderboardScreen'),
    roomInput: document.getElementById('roomInputScreen'),
    chatOnly: document.getElementById('chatOnlyScreen')
};

const gameOverModal = document.getElementById('gameOverModal');
const winnerText = document.getElementById('winnerText');

// Game UI
const cells = document.querySelectorAll('.cell');
const winLine = document.getElementById('winLine');
const emojiBtns = document.querySelectorAll('.emoji-btn');
const turnIndicator = document.getElementById('turnIndicator');
const stats = {
    x: document.getElementById('scoreX'),
    o: document.getElementById('scoreO'),
    nameX: document.getElementById('nameX'),
    nameO: document.getElementById('nameO'),
    emojiX: document.getElementById('emojiX'),
    emojiO: document.getElementById('emojiO')
};

const chatHistory = document.getElementById('chatHistory');
const chatInput = document.getElementById('chatInput');
const btnSendChat = document.getElementById('btnSendChat');

// --- State ---
let isBotMode = false;
let botInstance = null;
let botDifficulty = 'easy'; // default
let localBoard = Array(9).fill(null);
let myRole = null;
let currentTurn = 'X';
let gameActive = false;
let scores = { X: 0, O: 0 };
let currentUser = null; // { id, username, elo, wins }
let currentRoomCode = null;

// --- Initialization & PWA ---
window.onload = () => {
    // Try to load cached user
    const savedUser = localStorage.getItem('neonToeUser');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        updateProfileUI();
    }

    // Register Service Worker for PWA
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js').catch(err => {
                console.log('SW registration failed: ', err);
            });
        });
  }
};

let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    // Show the install modal periodically or on load
    const installModal = document.getElementById('installModal');
    if (!localStorage.getItem('pwaPromptSkipped')) {
        setTimeout(() => installModal.classList.add('active'), 2000);
    }
});

document.getElementById('btnInstallPwa').addEventListener('click', async () => {
    document.getElementById('installModal').classList.remove('active');
    if (deferredPrompt) {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            console.log('User accepted the install prompt');
        }
        deferredPrompt = null;
    }
});
document.getElementById('btnCloseInstall').addEventListener('click', () => {
    localStorage.setItem('pwaPromptSkipped', 'true');
    document.getElementById('installModal').classList.remove('active');
});

// --- Utility Functions ---
const switchScreen = (screenName) => {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    if (screens[screenName]) screens[screenName].classList.add('active');
    gameOverModal.classList.remove('active');
};

const triggerHaptic = (ms = 50) => {
    if (navigator.vibrate) navigator.vibrate(ms);
};

// --- Audio Hooks ---
const playSound = (type, isX) => {
    if (!window.neonSynth) return;
    if (type === 'move') window.neonSynth.playMoveSound(isX);
    else if (type === 'win') window.neonSynth.playWinSound();
    else if (type === 'loss') window.neonSynth.playLossSound();
    else if (type === 'draw') window.neonSynth.playDrawSound();
    else if (type === 'emoji') window.neonSynth.playEmojiPop();
};

// --- User Profile & Auth ---
document.getElementById('gameModeStats').addEventListener('click', () => {
    switchScreen('auth');
});

document.getElementById('btnLogin').addEventListener('click', async () => {
    const user = document.getElementById('usernameInput').value.trim();
    const pass = document.getElementById('passwordInput').value.trim();
    const errEl = document.getElementById('authError');
    errEl.style.display = 'none';

    if (!user || !pass) {
        errEl.textContent = 'Enter username and password.';
        errEl.style.display = 'block';
        return;
    }

    try {
        // Try login first
        let res = await fetch('/api/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: user, password: pass })
        });

        if (res.status === 401 || res.status === 404) {
            // Try register if login fails (simple unified form)
            res = await fetch('/api/register', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: user, password: pass })
            });
        }

        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        currentUser = data;
        localStorage.setItem('neonToeUser', JSON.stringify(data));
        updateProfileUI();
    } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
    }
});

document.getElementById('btnLogout').addEventListener('click', () => {
    currentUser = null;
    localStorage.removeItem('neonToeUser');
    updateProfileUI();
});

const updateProfileUI = () => {
    if (currentUser) {
        document.getElementById('authForm').style.display = 'none';
        document.getElementById('profileDetails').style.display = 'block';
        document.getElementById('profileName').textContent = currentUser.username;
        document.getElementById('profileElo').textContent = currentUser.elo;
        document.getElementById('profileWins').textContent = currentUser.wins;
        document.getElementById('gameModeText').textContent = `👤 ${currentUser.username}`;
    } else {
        document.getElementById('authForm').style.display = 'flex';
        document.getElementById('profileDetails').style.display = 'none';
        document.getElementById('gameModeText').textContent = 'Profile / Login';
    }
};

document.getElementById('btnBackToMenuFromAuth').addEventListener('click', () => switchScreen('menu'));

// --- Leaderboard ---
document.getElementById('btnLeaderboardToggle').addEventListener('click', async () => {
    switchScreen('leaderboard');
    const tbody = document.getElementById('leaderboardBody');
    tbody.innerHTML = '<tr><td colspan="4">Loading...</td></tr>';

    try {
        const res = await fetch('/api/leaderboard');
        const data = await res.json();
        tbody.innerHTML = '';
        data.forEach((player, i) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><b>${i + 1}</b></td>
                <td style="color:var(--neon-x);">${player.username}</td>
                <td><b>${player.elo}</b></td>
                <td style="color:var(--text-secondary);">${player.wins}W / ${player.losses}L</td>
            `;
            tbody.appendChild(tr);
        });
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="4">Error loading leaderboard</td></tr>';
    }
});
document.getElementById('btnBackToMenuFromLeaderboard').addEventListener('click', () => switchScreen('menu'));

// --- Bot Difficulty Selection ---
document.querySelectorAll('.btn-diff').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.btn-diff').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        botDifficulty = e.target.getAttribute('data-diff');
    });
});

// --- Menu Navigation & Modes ---
document.getElementById('btnBot').addEventListener('click', () => {
    isBotMode = true;
    startBotGame();
});

document.getElementById('btnMultiplayer').addEventListener('click', () => {
    isBotMode = false;
    currentRoomCode = null;
    document.getElementById('roomCodeDisplayContainer').style.display = 'none';
    document.getElementById('waitingSubtext').textContent = "Public Matchmaking (Auto)";
    switchScreen('waiting');
    ensureSocket();
    socket.emit('joinGame', currentUser ? currentUser.username : 'Guest');
});

document.getElementById('btnCreateRoom').addEventListener('click', () => {
    isBotMode = false;
    ensureSocket();
    socket.emit('createPrivateRoom', currentUser ? currentUser.username : 'Guest');
    document.getElementById('waitingSubtext').textContent = "Waiting for friend to join with code...";
    switchScreen('waiting');
});

document.getElementById('btnJoinRoom').addEventListener('click', () => {
    window.isJoiningChatOnly = false;
    switchScreen('roomInput');
});

document.getElementById('btnSubmitRoomCode').addEventListener('click', () => {
    const code = document.getElementById('roomCodeInput').value.trim();
    if (code.length < 4) return;
    isBotMode = false;
    currentRoomCode = code;
    ensureSocket();
    if (window.isJoiningChatOnly) {
        window.currentChatOnlyCode = code;
        socket.emit('joinPrivateChat', { code, username: currentUser ? currentUser.username : 'Guest' });
    } else {
        socket.emit('joinPrivateRoom', { code, username: currentUser ? currentUser.username : 'Guest' });
    }
});
document.getElementById('btnBackToMenuFromRoom').addEventListener('click', () => switchScreen('menu'));

document.getElementById('btnCancelWait').addEventListener('click', () => {
    if (socket) socket.emit('leaveRoom');
    switchScreen('menu');
});

// Room Link Copy
document.getElementById('btnCopyRoomLink').addEventListener('click', () => {
    const url = `${window.location.origin}?room=${currentRoomCode}`;
    navigator.clipboard.writeText(url).then(() => {
        const btn = document.getElementById('btnCopyRoomLink');
        btn.textContent = 'Copied!';
        setTimeout(() => btn.textContent = 'Copy Invite Link', 2000);
    });
});

// Auto-join from URL parameter
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.has('room')) {
    window.isJoiningChatOnly = false;
    const code = urlParams.get('room');
    document.getElementById('roomCodeInput').value = code;
    switchScreen('roomInput');
    // Clean URL
    window.history.replaceState({}, document.title, "/");
} else if (urlParams.has('chatRoom')) {
    window.isJoiningChatOnly = true;
    const code = urlParams.get('chatRoom');
    document.getElementById('roomCodeInput').value = code;
    switchScreen('roomInput');
    window.history.replaceState({}, document.title, "/");
}


// --- Game Setup ---
function startBotGame() {
    botInstance = new Bot('O', botDifficulty);
    myRole = 'X';
    currentTurn = 'X';
    resetBoardUI();

    stats.nameX.textContent = currentUser ? currentUser.username : "You";
    stats.nameO.textContent = `Bot (${botDifficulty})`;

    switchScreen('game');
    updateTurnIndicator();
}

function ensureSocket() {
    if (!socket) {
        socket = io();
        setupSocketListeners();
    }
}

function setupSocketListeners() {
    socket.on('onlineCount', (count) => {
        // can show somewhere if desired
    });

    socket.on('waiting', () => {
        // Handled by btnMultiplayer logic
    });

    socket.on('privateRoomCreated', (data) => {
        currentRoomCode = data.code;
        document.getElementById('roomCodeDisplayContainer').style.display = 'block';
        document.getElementById('roomCodeDisplay').textContent = data.code;
    });

    socket.on('privateChatCreated', (data) => {
        window.currentChatOnlyCode = data.code;
        document.getElementById('chatOnlyCodeContainer').style.display = 'block';
        document.getElementById('chatOnlyRoomCode').textContent = data.code;
        const history = document.getElementById('chatOnlyHistory');
        if (history) history.innerHTML = '<div class="chat-system" id="chatOnlySystemText">Waiting for friend to join...</div>';
        switchScreen('chatOnly');
    });

    socket.on('chatStart', (data) => {
        window.currentChatOnlyCode = data.room;
        document.getElementById('chatOnlyCodeContainer').style.display = 'block';
        document.getElementById('chatOnlyRoomCode').textContent = data.room;
        const sysText = document.getElementById('chatOnlySystemText');
        if (sysText) sysText.textContent = `Chat started with ${data.opponentName || 'Opponent'}!`;
        switchScreen('chatOnly');
    });

    socket.on('joinError', (data) => {
        const err = document.getElementById('roomJoinError');
        err.textContent = data.message;
        err.style.display = 'block';
    });

    socket.on('gameStart', (data) => {
        myRole = data.role;
        currentTurn = 'X';
        resetBoardUI();

        stats.nameX.textContent = myRole === 'X' ? (currentUser ? currentUser.username : "You") : (data.opponentName || "Opponent");
        stats.nameO.textContent = myRole === 'O' ? (currentUser ? currentUser.username : "You") : (data.opponentName || "Opponent");

        if (myRole === 'X') {
            stats.nameX.textContent += " (You)";
        } else {
            stats.nameO.textContent += " (You)";
        }

        switchScreen('game');
        updateTurnIndicator();
    });

    socket.on('moveUpdate', (data) => {
        const cell = document.querySelector(`.cell[data-index="${data.index}"]`);
        cell.textContent = data.role;
        cell.classList.add(data.role.toLowerCase());

        playSound('move', data.role === 'X');

        currentTurn = data.nextTurn;
        updateTurnIndicator();
    });

    socket.on('gameOver', (result) => {
        handleGameOver(result);
    });

    socket.on('statsUpdated', () => {
        // Fetch fresh profile data if logged in
        if (currentUser) {
            fetch(`/api/user/${currentUser.id}`)
                .then(r => r.json())
                .then(user => {
                    currentUser = user;
                    localStorage.setItem('neonToeUser', JSON.stringify(currentUser));
                    updateProfileUI();
                });
        }
    });

    socket.on('opponentDisconnected', () => {
        alert('Opponent disconnected or left the room.');
        gameActive = false;
        switchScreen('menu');
    });

    socket.on('receiveEmoji', (emoji) => {
        showEmojiPopup(emoji, myRole === 'X' ? 'O' : 'X');
    });

    socket.on('receiveChatMessage', (data) => {
        const isChatOnly = screens.chatOnly.classList.contains('active');
        const container = isChatOnly ? document.getElementById('chatOnlyHistory') : chatHistory;
        appendChatMessage(data.senderName, data.message, false, container);
        playSound('emoji', data.senderRole === 'X');
    });
}

function resetBoardUI() {
    gameActive = true;
    localBoard = Array(9).fill(null);
    winLine.style.opacity = '0';
    document.getElementById('gameScreen').classList.remove('shake');

    cells.forEach(cell => {
        cell.textContent = '';
        cell.className = 'cell';
    });

    chatHistory.innerHTML = '<div class="chat-system">Match started! Say hi...</div>';
}

// --- Gameplay Logic ---
cells.forEach(cell => {
    cell.addEventListener('click', () => {
        if (!gameActive || currentTurn !== myRole) return;
        const index = parseInt(cell.getAttribute('data-index'));
        if (cell.textContent !== '') return;

        triggerHaptic(30);

        if (isBotMode) {
            makeLocalMove(index, myRole);
        } else {
            socket.emit('makeMove', index);
        }
    });
});

function handleGameOver(result) {
    gameActive = false;
    let didIWin = false;
    let isDraw = false;

    if (result.winner === 'Draw') {
        isDraw = true;
        winnerText.textContent = "It's a Draw!";
        winnerText.className = 'winner-text draw';
        playSound('draw', null);
    } else {
        didIWin = result.winner === myRole;
        winnerText.textContent = didIWin ? "You Win! 🎉" : "You Lose! 💀";
        winnerText.className = `winner-text ${result.winner.toLowerCase()}`;

        if (result.winner === 'X') {
            scores.X++;
            stats.x.textContent = scores.X;
        } else {
            scores.O++;
            stats.o.textContent = scores.O;
        }

        if (result.pattern) drawWinLine(result.pattern);

        if (didIWin) {
            playSound('win', null);
            triggerHaptic([100, 50, 100, 50, 200]);
        } else {
            document.getElementById('gameScreen').classList.add('shake');
            playSound('loss', null);
            triggerHaptic(300);
        }

        if (isBotMode) {
            if (result.winner === botInstance.role) {
                showEmojiPopup('😎', botInstance.role);
                setTimeout(() => showEmojiPopup('😭', myRole), 800);
            } else {
                showEmojiPopup('😭', botInstance.role);
            }
        }
    }

    setTimeout(() => {
        gameOverModal.classList.add('active');
    }, 1200);
}

// --- Bot Logic Integration ---
function makeLocalMove(index, role) {
    localBoard[index] = role;
    const cell = document.querySelector(`.cell[data-index="${index}"]`);
    cell.textContent = role;
    cell.classList.add(role.toLowerCase());

    playSound('move', role === 'X');

    const winResult = botInstance.checkWin(localBoard);
    if (winResult) {
        // Format to match socket payload
        const formattedResult = winResult === 'Draw' ? { winner: 'Draw' } : { winner: winResult, pattern: findPattern(localBoard) };
        handleGameOver(formattedResult);
        return;
    }

    currentTurn = role === 'X' ? 'O' : 'X';
    updateTurnIndicator();

    if (currentTurn === botInstance.role && gameActive) {
        setTimeout(botTurn, botDifficulty === 'easy' ? 400 : 700);
    }
}

function botTurn() {
    if (!gameActive) return;
    const moveIndex = botInstance.getBestMove(localBoard);
    if (moveIndex !== -1) {
        makeLocalMove(moveIndex, botInstance.role);
    }
}

function findPattern(board) {
    const winPatterns = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    for (const pattern of winPatterns) {
        const [a, b, c] = pattern;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return pattern;
        }
    }
    return null;
}

// --- UI Interaction Events ---
document.getElementById('restartBtn').addEventListener('click', () => {
    gameOverModal.classList.remove('active');
    if (isBotMode) {
        startBotGame();
    } else {
        if (currentRoomCode) {
            // Re-join private room automatically to play again
            // We just wait for opponent to also click restart (not fully spec'd, but simple fix is jump to waiting)
            switchScreen('menu');
        } else {
            socket.emit('joinGame', currentUser ? currentUser.username : 'Guest');
            switchScreen('waiting');
            document.getElementById('waitingSubtext').textContent = "Public Matchmaking (Auto)";
        }
    }
});

document.getElementById('btnBackToMenuFromGame').addEventListener('click', () => {
    gameOverModal.classList.remove('active');
    if (!isBotMode && socket) socket.emit('leaveRoom');
    switchScreen('menu');
});

// Emoji Chat
emojiBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        if (!gameActive) return;
        const emoji = btn.textContent;
        triggerHaptic(20);
        showEmojiPopup(emoji, myRole);

        if (!isBotMode) {
            socket.emit('sendEmoji', emoji);
        } else {
            // Bot reaction
            if (emoji === '😂' || emoji === '🤡') setTimeout(() => showEmojiPopup('😡', botInstance.role), 1000);
            else if (emoji === '😭') setTimeout(() => showEmojiPopup('😎', botInstance.role), 1000);
        }
    });
});

// Chat Logic
function appendChatMessage(senderInfo, message, isMe = false, container = chatHistory) {
    const div = document.createElement('div');
    div.className = `chat-message ${isMe ? 'me' : 'them'}`;

    // Safely inject text
    const senderSpan = document.createElement('span');
    senderSpan.className = 'sender';
    senderSpan.textContent = senderInfo;

    const textNode = document.createTextNode(' ' + message);
    div.appendChild(senderSpan);
    div.appendChild(textNode);

    if (container) {
        container.appendChild(div);
        container.scrollTop = container.scrollHeight;
    }
}

btnSendChat.addEventListener('click', () => {
    if (!gameActive) return;
    const msg = chatInput.value.trim();
    if (!msg) return;

    appendChatMessage('You', msg, true, chatHistory);
    chatInput.value = '';

    if (!isBotMode) {
        socket.emit('sendChatMessage', msg);
    } else {
        // Bot auto-reply
        setTimeout(() => {
            if (!gameActive) return;
            const replies = ['Beep boop.', 'I am calculating...', 'Nice try!', 'Good move human.'];
            appendChatMessage(`Bot (${botDifficulty})`, replies[Math.floor(Math.random() * replies.length)], false, chatHistory);
            playSound('emoji', false);
        }, 800 + Math.random() * 500);
    }
});

chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') btnSendChat.click();
});

// Social Share Intents
document.getElementById('btnShareX').addEventListener('click', () => {
    const text = encodeURIComponent(`I just finished a game of Neon Tic Tac Toe! Play against me: ${window.location.origin}`);
    window.open(`https://twitter.com/intent/tweet?text=${text}`, '_blank');
});

document.getElementById('btnShareWA').addEventListener('click', () => {
    const text = encodeURIComponent(`Play Neon Tic Tac Toe with me: ${window.location.origin}`);
    window.open(`https://wa.me/?text=${text}`, '_blank');
});

// --- UI Helpers ---
function updateTurnIndicator() {
    if (currentTurn === myRole) {
        turnIndicator.textContent = 'Your Turn';
    } else {
        turnIndicator.textContent = 'Opponent Thinking...';
    }
    turnIndicator.className = `turn-indicator active-${currentTurn.toLowerCase()}`;
}

function showEmojiPopup(emoji, role) {
    const popup = role === 'X' ? stats.emojiX : stats.emojiO;
    popup.classList.remove('show');
    void popup.offsetWidth;
    popup.textContent = emoji;
    popup.classList.add('show');
    playSound('emoji', role === 'X');
}

function drawWinLine(pattern) {
    const c1 = cells[pattern[0]];
    const c3 = cells[pattern[2]];

    const r1 = c1.getBoundingClientRect();
    const r3 = c3.getBoundingClientRect();
    const containerRect = document.querySelector('.board-container').getBoundingClientRect();

    const x1 = r1.left + r1.width / 2 - containerRect.left;
    const y1 = r1.top + r1.height / 2 - containerRect.top;
    const x2 = r3.left + r3.width / 2 - containerRect.left;
    const y2 = r3.top + r3.height / 2 - containerRect.top;

    const length = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
    const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;

    winLine.style.width = `${length}px`;
    winLine.style.height = '8px';
    winLine.style.left = `${x1}px`;
    winLine.style.top = `${y1 - 4}px`;
    winLine.style.transform = `rotate(${angle}deg)`;

    const color = cells[pattern[0]].textContent === 'X' ? 'var(--neon-x)' : 'var(--neon-o)';
    winLine.style.background = color;
    winLine.style.boxShadow = `0 0 15px ${color}`;
    winLine.style.opacity = '1';
}

// --- Private Chat Only Handlers ---
document.getElementById('btnCreateChatRoom').addEventListener('click', () => {
    isBotMode = false;
    window.isJoiningChatOnly = true;
    ensureSocket();
    socket.emit('createPrivateChat', currentUser ? currentUser.username : 'Guest');
});

document.getElementById('btnJoinChatRoom').addEventListener('click', () => {
    window.isJoiningChatOnly = true;
    switchScreen('roomInput');
});

const btnLeaveChatOnly = document.getElementById('btnLeaveChatOnly');
if (btnLeaveChatOnly) {
    btnLeaveChatOnly.addEventListener('click', () => {
        if (socket) socket.emit('leaveRoom');
        switchScreen('menu');
    });
}

const chatOnlyInput = document.getElementById('chatOnlyInput');
const btnSendChatOnly = document.getElementById('btnSendChatOnly');
const chatOnlyHistory = document.getElementById('chatOnlyHistory');

if (btnSendChatOnly) {
    btnSendChatOnly.addEventListener('click', () => {
        const msg = chatOnlyInput.value.trim();
        if (!msg) return;

        chatOnlyInput.value = '';
        appendChatMessage('You', msg, true, chatOnlyHistory);

        ensureSocket();
        socket.emit('sendChatMessage', msg);
    });

    chatOnlyInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') btnSendChatOnly.click();
    });
}

document.querySelectorAll('.chat-only-emoji').forEach(btn => {
    btn.addEventListener('click', () => {
        const emoji = btn.textContent;
        triggerHaptic(20);
        appendChatMessage('You', emoji, true, chatOnlyHistory);
        socket.emit('sendChatMessage', emoji);
    });
});

const btnCopyChatOnlyLink = document.getElementById('btnCopyChatOnlyLink');
if (btnCopyChatOnlyLink) {
    btnCopyChatOnlyLink.addEventListener('click', () => {
        const url = `${window.location.origin}?chatRoom=${window.currentChatOnlyCode}`;
        navigator.clipboard.writeText(url).then(() => {
            btnCopyChatOnlyLink.textContent = 'Copied!';
            setTimeout(() => btnCopyChatOnlyLink.textContent = 'Copy Invite Link', 2000);
        });
    });
}
