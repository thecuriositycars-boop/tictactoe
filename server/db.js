const path = require('path');
const fs = require('fs');

// Ensure data directory exists
const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'users.json');

// In-memory store
let users = {};
let nextId = 1;

// Load existing data
try {
    if (fs.existsSync(dbPath)) {
        const data = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
        users = data.users || {};
        nextId = data.nextId || 1;
        console.log('Loaded users from JSON file.');
    } else {
        console.log('No existing user data found. Starting fresh.');
    }
} catch (err) {
    console.error('Error loading users.json', err);
}

const saveDb = () => {
    try {
        fs.writeFileSync(dbPath, JSON.stringify({ users, nextId }, null, 2));
    } catch (err) {
        console.error('Error saving users.json', err);
    }
};

// User Authentication & Registration
const registerUser = (username, password) => {
    return new Promise((resolve, reject) => {
        const usernameLower = username.toLowerCase();
        
        // Check if exists
        const exists = Object.values(users).some(u => u.username.toLowerCase() === usernameLower);
        if (exists) {
            return reject(new Error('Username already exists'));
        }

        const id = nextId++;
        const newUser = {
            id,
            username,
            password, // In a real app, hash this!
            wins: 0,
            losses: 0,
            draws: 0,
            elo: 1000,
            createdAt: new Date().toISOString()
        };

        users[id] = newUser;
        saveDb();
        
        // Don't send password back
        const { password: _, ...userWithoutPass } = newUser;
        resolve(userWithoutPass);
    });
};

const loginUser = (username, password) => {
    return new Promise((resolve, reject) => {
        const usernameLower = username.toLowerCase();
        const user = Object.values(users).find(u => u.username.toLowerCase() === usernameLower && u.password === password);
        
        if (user) {
            const { password: _, ...userWithoutPass } = user;
            resolve(userWithoutPass);
        } else {
            reject(new Error('Invalid credentials'));
        }
    });
};

const getUserById = (id) => {
    return new Promise((resolve, reject) => {
        const user = users[id];
        if (user) {
            const { password: _, ...userWithoutPass } = user;
            resolve(userWithoutPass);
        } else {
            reject(new Error('User not found'));
        }
    });
};

// Match Results & Stats
const updateStats = (winnerUsername, loserUsername, isDraw) => {
    return new Promise((resolve) => {
        const getUserIdByUsername = (uname) => {
            const u = Object.values(users).find(u => u.username.toLowerCase() === uname.toLowerCase());
            return u ? u.id : null;
        };

        if (isDraw && winnerUsername && loserUsername) {
            const id1 = getUserIdByUsername(winnerUsername);
            const id2 = getUserIdByUsername(loserUsername);
            if (id1) users[id1].draws++;
            if (id2) users[id2].draws++;
        } else if (!isDraw) {
            if (winnerUsername) {
                const wId = getUserIdByUsername(winnerUsername);
                if (wId) {
                    users[wId].wins++;
                    users[wId].elo += 25;
                }
            }
            if (loserUsername) {
                const lId = getUserIdByUsername(loserUsername);
                if (lId) {
                    users[lId].losses++;
                    users[lId].elo = Math.max(0, users[lId].elo - 20);
                }
            }
        }
        
        saveDb();
        resolve();
    });
};

// Leaderboard
const getLeaderboard = (limit = 10) => {
    return new Promise((resolve) => {
        const allUsers = Object.values(users).map(u => {
            const { password, ...rest } = u;
            return rest;
        });

        // Sort by elo desc, then wins desc
        allUsers.sort((a, b) => {
            if (b.elo !== a.elo) return b.elo - a.elo;
            return b.wins - a.wins;
        });

        resolve(allUsers.slice(0, limit));
    });
};

module.exports = {
    registerUser,
    loginUser,
    getUserById,
    updateStats,
    getLeaderboard
};
