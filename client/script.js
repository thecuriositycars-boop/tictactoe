const socket = io();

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

// Game State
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

// Socket Events
socket.on('connect', () => {
  socket.emit('joinGame');
});

socket.on('onlineCount', (count) => {
  onlineCountEl.textContent = `${count} Online`;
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
    drawWinLine(result.pattern);
    playSound('win');
  }
  setTimeout(() => {
    gameOverModal.classList.add('active');
  }, 1000); // show modal after 1s
});

socket.on('opponentDisconnected', () => {
  alert('Opponent disconnected!');
  gameActive = false;
  socket.emit('joinGame'); // go back to waiting
});

socket.on('receiveEmoji', (emoji) => {
  // If we receive an emoji, it's from the opponent
  showEmojiPopup(emoji, myRole === 'X' ? 'O' : 'X');
});

// Interactions
cells.forEach(cell => {
  cell.addEventListener('click', () => {
    if (!gameActive || currentTurn !== myRole) return;
    const index = cell.getAttribute('data-index');
    if (cell.textContent !== '') return;
    
    socket.emit('makeMove', index);
  });
});

restartBtn.addEventListener('click', () => {
  socket.emit('joinGame');
  gameOverModal.classList.remove('active');
  waitingScreen.classList.add('active');
  gameScreen.classList.remove('active');
});

emojiBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    if (!gameActive) return;
    const emoji = btn.textContent;
    // Send to server
    socket.emit('sendEmoji', emoji);
    // Show on our own side immediately
    showEmojiPopup(emoji, myRole);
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
