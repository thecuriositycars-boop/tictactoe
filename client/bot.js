class Bot {
    constructor(role, difficulty = 'hard') {
        this.role = role;
        this.opponent = role === 'X' ? 'O' : 'X';
        this.difficulty = difficulty; // 'easy', 'medium', 'hard'
    }

    getBestMove(board) {
        if (this.difficulty === 'easy') {
            return this.getRandomMove(board);
        }

        if (this.difficulty === 'medium') {
            // 60% chance to play optimal, 40% random
            if (Math.random() < 0.4) {
                return this.getRandomMove(board);
            }
        }

        // Hard mode (or optimal fallback for medium)
        let bestScore = -Infinity;
        let move = -1;
        
        let emptyCount = board.filter(c => c === null).length;
        if (emptyCount === 9) {
            // First move: pick a random corner or center
            const starts = [0, 2, 4, 6, 8];
            return starts[Math.floor(Math.random() * starts.length)];
        }

        for (let i = 0; i < 9; i++) {
            if (board[i] === null) {
                board[i] = this.role;
                let score = this.minimax(board, 0, false);
                board[i] = null;
                if (score > bestScore) {
                    bestScore = score;
                    move = i;
                }
            }
        }
        return move;
    }

    getRandomMove(board) {
        let emptyIndices = [];
        for (let i = 0; i < 9; i++) {
            if (board[i] === null) emptyIndices.push(i);
        }
        if (emptyIndices.length === 0) return -1;
        return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
    }

    minimax(board, depth, isMaximizing) {
        let result = this.checkWin(board);
        if (result !== null) {
            if (result === this.role) return 10 - depth;
            if (result === this.opponent) return -10 + depth;
            return 0; // Draw
        }

        if (isMaximizing) {
            let bestScore = -Infinity;
            for (let i = 0; i < 9; i++) {
                if (board[i] === null) {
                    board[i] = this.role;
                    let score = this.minimax(board, depth + 1, false);
                    board[i] = null;
                    bestScore = Math.max(score, bestScore);
                }
            }
            return bestScore;
        } else {
            let bestScore = Infinity;
            for (let i = 0; i < 9; i++) {
                if (board[i] === null) {
                    board[i] = this.opponent;
                    let score = this.minimax(board, depth + 1, true);
                    board[i] = null;
                    bestScore = Math.min(score, bestScore);
                }
            }
            return bestScore;
        }
    }

    checkWin(board) {
        const winPatterns = [
            [0, 1, 2], [3, 4, 5], [6, 7, 8],
            [0, 3, 6], [1, 4, 7], [2, 5, 8],
            [0, 4, 8], [2, 4, 6]
        ];
        for (const pattern of winPatterns) {
            const [a, b, c] = pattern;
            if (board[a] && board[a] === board[b] && board[a] === board[c]) {
                return board[a];
            }
        }
        if (!board.includes(null)) return 'Draw';
        return null;
    }
}
