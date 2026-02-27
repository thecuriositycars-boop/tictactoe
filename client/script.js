let socket = null; // Don't connect immediately

// DOM Elements
const onlineCountEl = document.getElementById('onlineCount');
const waitingScreen = document.getElementById('waitingScreen');
const gameScreen = document.getElementById('gameScreen');
const gameOverModal = document.getElementById('gameOverModal');
const winnerText = document.getElementById('winnerText');
const restartBtn = document.getElementById('restartBtn');
const turnIndicator = document.getElementById('turnIndicator');
const scoreXEl = document.getElementById('scoreX');
const scoreOEl = document.getElementById('scoreO');
const cells = document.querySelectorAll('.cell');
const winLine = document.getElementById('winLine');
const emojiBtns = document.querySelectorAll('.emoji-btn');
const emojiPopupX = document.getElementById('emojiX');
const emojiPopupO = document.getElementById('emojiO');
const menuScreen = document.getElementById('menuScreen');
const btnMultiplayer = document.getElementById('btnMultiplayer');
const btnBot = document.getElementById('btnBot');

// Game State
let isBotMode = false;
let botInstance = null;
let localBoard = Array(9).fill(null);
let myRole = null;
let currentTurn = 'X';
let gameActive = false;
let scoreX = 0;
let scoreO = 0;

// Audio Synthesizer (Web Audio API) for sounds
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  osc.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  
  if (type === 'move') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(400, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(600, audioCtx.currentTime + 0.1);
    gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.1);
  } else if (type === 'win') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, audioCtx.currentTime);
    osc.frequency.setValueAtTime(554, audioCtx.currentTime + 0.1);
    osc.frequency.setValueAtTime(659, audioCtx.currentTime + 0.2);
    gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.5);
  }
}

// Mode Selection
btnMultiplayer.addEventListener('click', () => {
  isBotMode = false;
  menuScreen.classList.remove('active');
  waitingScreen.classList.add('active');
  document.getElementById('gameModeStats').innerHTML = '<div class="pulse-dot"></div><span id="onlineCount">Connecting...</span>';
  startMultiplayer();
});

btnBot.addEventListener('click', () => {
  isBotMode = true;
  menuScreen.classList.remove('active');
  document.getElementById('gameModeStats').innerHTML = '<span>vs Bot 🤖</span>';
  startBotGame();
});

function startBotGame() {
  botInstance = new Bot('O');
  myRole = 'X';
  currentTurn = 'X';
  gameActive = true;
  localBoard = Array(9).fill(null);

  // UI Updates
  waitingScreen.classList.remove('active');
  gameScreen.classList.add('active');
  gameOverModal.classList.remove('active');
  winLine.style.opacity = '0';

  cells.forEach(cell => {
    cell.textContent = '';
    cell.className = 'cell';
  });

  updateTurnIndicator();
}

function startMultiplayer() {
  socket = io();

  socket.on('connect', () => {
    socket.emit('joinGame');
  });

  socket.on('onlineCount', (count) => {
      const onlineEl = document.getElementById('onlineCount');
      if (onlineEl) onlineEl.textContent = `${count} PvP`;
    });

  socket.on('waiting', () => {
    waitingScreen.classList.add('active');
    gameScreen.classList.remove('active');
    gameOverModal.classList.remove('active');
  });

  socket.on('gameStart', (data) => {
    myRole = data.role;
    currentTurn = 'X';
    gameActive = true;

      waitingScreen.classList.remove('active');
      gameScreen.classList.add('active');
      gameOverModal.classList.remove('active');
      winLine.style.opacity = '0';

      cells.forEach(cell => {
        cell.textContent = '';
        cell.className = 'cell';
      });

      updateTurnIndicator();
    });

  socket.on('moveUpdate', (data) => {
    const cell = document.querySelector(`.cell[data-index="${data.index}"]`);
    cell.textContent = data.role;
    cell.classList.add(data.role.toLowerCase());

    playSound('move');

    currentTurn = data.nextTurn;
    updateTurnIndicator();
  });

  socket.on('gameOver', (result) => {
      handleGameOver(result);
    });

  socket.on('opponentDisconnected', () => {
    alert('Opponent disconnected!');
    gameActive = false;
    socket.emit('joinGame'); // go back to waiting
  });

  socket.on('receiveEmoji', (emoji) => {
    showEmojiPopup(emoji, myRole === 'X' ? 'O' : 'X');
  });
}

function handleGameOver(result) {
  gameActive = false;
  if (result.winner === 'Draw') {
    winnerText.textContent = "It's a Draw!";
    winnerText.className = 'winner-text draw';
  } else {
    winnerText.textContent = `${result.winner} Wins!`;
    winnerText.className = `winner-text ${result.winner.toLowerCase()}`;
    if (result.winner === 'X') {
        scoreX++;
        scoreXEl.textContent = scoreX;
    } else {
        scoreO++;
        scoreOEl.textContent = scoreO;
    }

    if (result.pattern) drawWinLine(result.pattern);
    playSound('win');

    if (isBotMode) {
      // Bot Expressions on game over
      if (result.winner === botInstance.role) {
        showEmojiPopup('😎', botInstance.role); // Bot wins -> Cool
        setTimeout(() => showEmojiPopup('😭', myRole), 800); // Player cries
      } else {
        showEmojiPopup('😭', botInstance.role); // Bot loses -> Cries
      }
    }
  }
  setTimeout(() => {
    gameOverModal.classList.add('active');
  }, 1000);
}

// Interactions
cells.forEach(cell => {
  cell.addEventListener('click', () => {
    if (!gameActive || currentTurn !== myRole) return;
    const index = parseInt(cell.getAttribute('data-index'));
    if (cell.textContent !== '') return;
    
    if (isBotMode) {
      makeLocalMove(index, myRole);
    } else {
      socket.emit('makeMove', index);
    }
  });
});

restartBtn.addEventListener('click', () => {
  gameOverModal.classList.remove('active');
  if (isBotMode) {
    startBotGame();
  } else {
    socket.emit('joinGame');
    waitingScreen.classList.add('active');
    gameScreen.classList.remove('active');
  }
});

emojiBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    if (!gameActive) return;
    const emoji = btn.textContent;
    // Show on our own side immediately
    showEmojiPopup(emoji, myRole);

    if (!isBotMode) {
      socket.emit('sendEmoji', emoji);
    } else {
      // Simple bot reaction to player emojis
      if (emoji === '😂' || emoji === '🤡') {
        setTimeout(() => showEmojiPopup('😡', botInstance.role), 1000);
      } else if (emoji === '😭') {
        setTimeout(() => showEmojiPopup('😎', botInstance.role), 1000);
      }
    }
  });
});

// Helpers
function updateTurnIndicator() {
  if (currentTurn === myRole) {
    turnIndicator.textContent = `Your Turn (${myRole})`;
  } else {
    turnIndicator.textContent = `Opponent's Turn (${currentTurn})`;
  }
  turnIndicator.className = `turn-indicator active-${currentTurn.toLowerCase()}`;
}

function drawWinLine(pattern) {
  // Pattern is [a, b, c]
  const c1 = cells[pattern[0]];
  const c3 = cells[pattern[2]];
  
  const r1 = c1.getBoundingClientRect();
  const r3 = c3.getBoundingClientRect();
  const containerRect = document.querySelector('.board-container').getBoundingClientRect();
  
  const x1 = r1.left + r1.width/2 - containerRect.left;
  const y1 = r1.top + r1.height/2 - containerRect.top;
  const x2 = r3.left + r3.width/2 - containerRect.left;
  const y2 = r3.top + r3.height/2 - containerRect.top;
  
  const length = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
  const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  
  winLine.style.width = `${length}px`;
  winLine.style.height = '8px';
  winLine.style.left = `${x1}px`;
  winLine.style.top = `${y1 - 4}px`;
  winLine.style.transform = `rotate(${angle}deg)`;
  
  // Optional neon glow matching winner color
  const color = cells[pattern[0]].textContent === 'X' ? 'var(--neon-x)' : 'var(--neon-o)';
  winLine.style.background = color;
  winLine.style.boxShadow = `0 0 15px ${color}`;
  
  winLine.style.opacity = '1';
}

function showEmojiPopup(emoji, role) {
  const popup = role === 'X' ? emojiPopupX : emojiPopupO;
  
  // Reset animation if it's already playing
  popup.classList.remove('show');
  void popup.offsetWidth; // trigger reflow
  
  popup.textContent = emoji;
  popup.classList.add('show');
}

function makeLocalMove(index, role) {
  localBoard[index] = role;

  const cell = document.querySelector(`.cell[data-index="${index}"]`);
  cell.textContent = role;
  cell.classList.add(role.toLowerCase());

  playSound('move');

  const winResult = evaluateLocalWin(localBoard);
  if (winResult) {
    handleGameOver(winResult);
    return;
  }

  currentTurn = role === 'X' ? 'O' : 'X';
  updateTurnIndicator();

  if (currentTurn === botInstance.role && gameActive) {
    setTimeout(botTurn, 600); // add slight delay for realism
  }
}

function botTurn() {
  if (!gameActive) return;

  // Evaluate if player just blundered before making a move
  const isPlayerBlunder = evaluateIfOpponentBlundered(localBoard, botInstance.role);
  if (isPlayerBlunder) {
    showEmojiPopup('😂', botInstance.role); // Bot laughs at blunder
  }

  const moveIndex = botInstance.getBestMove(localBoard);
  makeLocalMove(moveIndex, botInstance.role);
}

function evaluateIfOpponentBlundered(board, botRole) {
  // See if bot has an immediate winning move available
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) {
      board[i] = botRole;
      const result = botInstance.checkWin(board);
      board[i] = null;
      if (result === botRole) return true;
    }
  }
  return false;
}

function evaluateLocalWin(board) {
  const winPatterns = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];
  for (const pattern of winPatterns) {
    const [a, b, c] = pattern;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], pattern };
    }
  }
  if (!board.includes(null)) return { winner: 'Draw' };
  return null;
}

