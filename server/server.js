const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const db = require('./db.js'); // Import new database logic

require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// -------------------------------------------------------------------
// REST API ENDPOINTS (Auth & Leaderboard)
// -------------------------------------------------------------------

app.post('/api/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

        const user = await db.registerUser(username, password);
        res.status(201).json(user);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

        const user = await db.loginUser(username, password);
        res.status(200).json(user);
    } catch (error) {
        res.status(401).json({ error: error.message });
    }
});

app.get('/api/leaderboard', async (req, res) => {
    try {
        const leaders = await db.getLeaderboard(10);
        res.status(200).json(leaders);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch leaderboard' });
    }
});

app.get('/api/user/:id', async (req, res) => {
    try {
        const user = await db.getUserById(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });
        res.status(200).json(user);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch user' });
    }
});

// -------------------------------------------------------------------
// SOCKET.IO GAME LOGIC
// -------------------------------------------------------------------

let onlineUsers = 0;
let waitingPlayer = null; // For public matchmaking
const rooms = new Map(); // roomId -> { players: { socketId: { role, username } }, board: Array(9), turn: 'X', isPrivate: boolean }

const checkWin = (board) => {
    const winPatterns = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
        [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
        [0, 4, 8], [2, 4, 6]             // Diagonals
    ];
    for (const pattern of winPatterns) {
        const [a, b, c] = pattern;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return { winner: board[a], pattern };
        }
    }
    if (!board.includes(null)) return { winner: 'Draw' };
    return null;
};

// Generate random 5 character room code
const generateRoomCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
};

io.on('connection', (socket) => {
    onlineUsers++;
    io.emit('onlineCount', onlineUsers);

    // -- PRIVATE CHAT ONLY ROOMS --
    socket.on('createPrivateChat', (username) => {
        socket.username = username || null;
        const code = generateRoomCode();
        socket.join(code);
        socket.roomId = code;
        socket.isHost = true;

        rooms.set(code, {
            players: { [socket.id]: { username: socket.username, role: 'X' } },
            id: code,
            isPrivate: true,
            isChatOnly: true
        });

        socket.emit('privateChatCreated', { code });
    });

    socket.on('joinPrivateChat', ({ code, username }) => {
        socket.username = username || null;
        code = code.toUpperCase();

        const roomData = rooms.get(code);

        if (!roomData || !roomData.isChatOnly) {
            return socket.emit('joinError', { message: 'Chat room not found' });
        }

        const roomSockets = io.sockets.adapter.rooms.get(code);
        if (roomSockets && roomSockets.size >= 2) {
            return socket.emit('joinError', { message: 'Room is full' });
        }

        socket.join(code);
        socket.roomId = code;
        socket.isHost = false;

        roomData.players[socket.id] = { username: socket.username, role: 'O' };

        const hostSocketId = Array.from(roomSockets)[0];

        io.to(hostSocketId).emit('chatStart', { room: code, opponentName: socket.username });
        io.to(socket.id).emit('chatStart', { room: code, opponentName: roomData.players[hostSocketId].username });
    });

    // -- PUBLIC MATCHMAKING --
    socket.on('joinGame', (username) => {
        socket.username = username || null;

        if (waitingPlayer && waitingPlayer.id !== socket.id) {
            // Match found
            const room = `room_${waitingPlayer.id}_${socket.id}`;
            socket.join(room);
            waitingPlayer.join(room);

            // Randomly assign X and O
            const isX = Math.random() > 0.5;
            const roles = {
                [waitingPlayer.id]: { role: isX ? 'X' : 'O', username: waitingPlayer.username },
                [socket.id]: { role: isX ? 'O' : 'X', username: socket.username },
            };

            rooms.set(room, {
                players: roles,
                board: Array(9).fill(null),
                turn: 'X',
                id: room,
                isPrivate: false
            });

            socket.roomId = room;
            waitingPlayer.roomId = room;

            io.to(waitingPlayer.id).emit('gameStart', { role: roles[waitingPlayer.id].role, room, opponentName: socket.username });
            io.to(socket.id).emit('gameStart', { role: roles[socket.id].role, room, opponentName: waitingPlayer.username });

            waitingPlayer = null;
        } else {
            waitingPlayer = socket;
            socket.emit('waiting');
        }
    });

    // -- PRIVATE ROOMS --
    socket.on('createPrivateRoom', (username) => {
        socket.username = username || null;
        const code = generateRoomCode();
        socket.join(code);
        socket.roomId = code;
        socket.isHost = true;

        // Wait for opponent
        socket.emit('privateRoomCreated', { code });
    });

    socket.on('joinPrivateRoom', ({ code, username }) => {
        socket.username = username || null;
        code = code.toUpperCase();

        const roomSockets = io.sockets.adapter.rooms.get(code);

        if (!roomSockets) {
            return socket.emit('joinError', { message: 'Room not found' });
        }
        if (roomSockets.size >= 2) {
            return socket.emit('joinError', { message: 'Room is full' });
        }

        socket.join(code);
        socket.roomId = code;
        socket.isHost = false;

        // Start game
        const hostSocketId = Array.from(roomSockets)[0];
        const isX = Math.random() > 0.5;

        const roles = {
            [hostSocketId]: { role: isX ? 'X' : 'O', username: io.sockets.sockets.get(hostSocketId).username },
            [socket.id]: { role: isX ? 'O' : 'X', username: socket.username },
        };

        rooms.set(code, {
            players: roles,
            board: Array(9).fill(null),
            turn: 'X',
            id: code,
            isPrivate: true
        });

        io.to(hostSocketId).emit('gameStart', { role: roles[hostSocketId].role, room: code, opponentName: socket.username });
        io.to(socket.id).emit('gameStart', { role: roles[socket.id].role, room: code, opponentName: roles[hostSocketId].username });
    });

    // -- GAMEPLAY --
    socket.on('makeMove', async (index) => {
        const roomData = rooms.get(socket.roomId);
        if (!roomData) return;

        const playerInfo = roomData.players[socket.id];
        if (!playerInfo) return;
        const role = playerInfo.role;

        if (roomData.turn !== role) return; // Not their turn
        if (roomData.board[index] !== null) return; // Cell already filled
        if (index < 0 || index > 8) return; // Invalid index

        // Update board
        roomData.board[index] = role;
        roomData.turn = role === 'X' ? 'O' : 'X';

        // Broadcast move
        io.to(roomData.id).emit('moveUpdate', { index, role, nextTurn: roomData.turn });

        // Check win
        const winResult = checkWin(roomData.board);
        if (winResult) {
            let winnerUsername = null;
            let loserUsername = null;
            const isDraw = winResult.winner === 'Draw';

            if (!isDraw) {
                // Find winner and loser usernames
                for (const [sId, pInfo] of Object.entries(roomData.players)) {
                    if (pInfo.role === winResult.winner) {
                        winnerUsername = pInfo.username;
                    } else {
                        loserUsername = pInfo.username;
                    }
                }
            } else {
                // Draw: attach both usernames
                const playersArray = Object.values(roomData.players);
                if (playersArray.length === 2 && playersArray[0].username && playersArray[1].username) {
                    winnerUsername = playersArray[0].username;
                    loserUsername = playersArray[1].username;
                }
            }

            // Update stats in DB if they are registered users
            if (winnerUsername || loserUsername) {
                try {
                    await db.updateStats(winnerUsername, loserUsername, isDraw);
                    io.to(roomData.id).emit('statsUpdated');
                } catch (err) {
                    console.error('Error updating stats:', err);
                }
            }

            io.to(roomData.id).emit('gameOver', winResult);
            rooms.delete(roomData.id);
            // Players remain in socket room but the game state is cleared
        }
    });

    socket.on('sendEmoji', (emoji) => {
        const roomData = rooms.get(socket.roomId);
        if (!roomData) return;
        
        // Broadcast to the OTHER player in the room
        socket.to(roomData.id).emit('receiveEmoji', emoji);
    });

    socket.on('sendChatMessage', (message) => {
        const roomData = rooms.get(socket.roomId);
        if (!roomData) return;

        // Broadcast chat to the OTHER player in the room
        socket.to(roomData.id).emit('receiveChatMessage', {
            message,
            senderRole: roomData.players[socket.id]?.role,
            senderName: socket.username || 'Opponent'
        });
    });

    socket.on('leaveRoom', () => {
        if (socket.roomId) {
            socket.to(socket.roomId).emit('opponentDisconnected');
            socket.leave(socket.roomId);
            rooms.delete(socket.roomId);
            socket.roomId = null;
        }
        if (waitingPlayer === socket) {
            waitingPlayer = null;
        }
    });

    socket.on('disconnect', () => {
        onlineUsers--;
        io.emit('onlineCount', onlineUsers);

        if (waitingPlayer === socket) {
            waitingPlayer = null;
        }

        if (socket.roomId) {
            const roomData = rooms.get(socket.roomId);
            if (roomData) {
                // Notify other player
                socket.to(socket.roomId).emit('opponentDisconnected');
                rooms.delete(socket.roomId);
            }
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
