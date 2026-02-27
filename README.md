# Neon Tic Tac Toe Multiplayer

A production-ready Full HD (1920x1080) multiplayer Tic Tac Toe web game built with Node.js, Express, Socket.io, and Vanilla JS. It features a modern glassmorphism UI, neon glowing symbols, smooth animations, and real-time multiplayer auto-matching.

## Features

- **Real-time Multiplayer:** Auto-match players looking for a game.
- **Modern UI:** Glassmorphism overlay with a gorgeous dark gradient background.
- **Neon Glow Aesthetics:** Beautiful glowing X (cyan) and O (pink).
- **Audio Feedback:** Synthetic sounds played via the Web Audio API for moves and wins.
- **Server Authority:** Game state and winning logic are verified server-side to prevent cheating.
- **Responsive:** Scales beautifully to fit mobile screens.

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js, Express
- **Real-time Engine:** Socket.io

## Setup Instructions

### Prerequisites
- [Node.js](https://nodejs.org/) installed on your machine.

### Installation

1. Clone or download this repository.
2. Open a terminal and navigate to the project directory:
   ```bash
   cd tictactoe/server
   ```
3. Install the required dependencies:
   ```bash
   npm install
   ```

### Running Locally

1. Start the server:
   ```bash
   node server.js
   ```
2. Open your browser and navigate to `http://localhost:3000`.
3. Open a second window or tab to the same URL to test the multiplayer matching!

## Deployment Instructions

### Environment Variables
- `PORT`: (Optional) The server listens on `process.env.PORT || 3000`. Ensure your host exposes the correct port.

### Production Ready Features
- **CORS** is enabled for all origins by default in `server.js`.
- Express serves the `client` folder statically. 
- You can deploy this easily to platforms like Heroku, Render, Railway, or standard VPS with Nginx PM2.

Example PM2 deployment:
```bash
npm install -g pm2
pm2 start server.js --name "tictactoe-neon"
```

## Project Structure

```text
tictactoe/
 ├── server/
 │    ├── server.js          # Core backend logic + sockets
 │    ├── package.json       # Node dependencies
 └── client/
      ├── index.html         # Main UI
      ├── style.css          # Glassmorphism + Neon Styling
      ├── script.js          # Client socket logic & interactions
```
