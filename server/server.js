const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Serve static files from client directory
app.use(express.static(path.join(__dirname, '../client')));

let onlineUsers = 0;
let waitingPlayer = null;
const rooms = new Map(); // roomId -> { players: { socketId: role }, board: Array(9), turn: 'X' }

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

io.on('connection', (socket) => {
    onlineUsers++;
    io.emit('onlineCount', onlineUsers);

    socket.on('joinGame', () => {
        if (waitingPlayer && waitingPlayer.id !== socket.id) {
            // Match found
            const room = `room_${waitingPlayer.id}_${socket.id}`;
            socket.join(room);
            waitingPlayer.join(room);

            // Randomly assign X and O
            const isX = Math.random() > 0.5;
            const roles = {
                [waitingPlayer.id]: isX ? 'X' : 'O',
                [socket.id]: isX ? 'O' : 'X',
            };

            rooms.set(room, {
                players: roles,
                board: Array(9).fill(null),
                turn: 'X',
                id: room
            });

            socket.roomId = room;
            waitingPlayer.roomId = room;

            io.to(waitingPlayer.id).emit('gameStart', { role: roles[waitingPlayer.id], room });
            io.to(socket.id).emit('gameStart', { role: roles[socket.id], room });

            waitingPlayer = null;
        } else {
            waitingPlayer = socket;
            socket.emit('waiting');
        }
    });

    socket.on('makeMove', (index) => {
        const roomData = rooms.get(socket.roomId);
        if (!roomData) return;

        const role = roomData.players[socket.id];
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
            io.to(roomData.id).emit('gameOver', winResult);
            rooms.delete(roomData.id);
            // Optionally clear socket.roomId if we want them to play again cleanly 
            // But they will call joinGame and get a new room
        }
    });

    socket.on('sendEmoji', (emoji) => {
        const roomData = rooms.get(socket.roomId);
        if (!roomData) return;
        
        // Broadcast to the OTHER player in the room
        socket.to(roomData.id).emit('receiveEmoji', emoji);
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
