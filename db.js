/**
 * db.js
 * -------------------------------------------------------------
 * A very small "database" that stores everything in one JSON file
 * (data/db.json). This is the simplest possible option and needs
 * no extra software to install. If your app grows large later you
 * can swap this file for SQLite without changing the routes,
 * because the routes only use the functions exported below.
 *
 * Data shape:
 * {
 *   "users": {
 *     "<userId>": {
 *       "userId": "guest",
 *       "name": "Joy",
 *       "level": 1,
 *       "ip": 0,                      // Intellectual Points
 *       "streak": 0,
 *       "band": "beginner",
 *       "mistakes": { "grammar": 0, "vocab": 0, "pron": 0 },
 *       "savedWords": [ { "word": "articulate", "meaning": "..." } ],
 *       "progress": {},               // free-form per-level progress
 *       "updatedAt": "2025-..."
 *     }
 *   }
 * }
 * -------------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'db.json');

// Make sure the data folder and file exist on first run.
function ensureDb() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify({ users: {} }, null, 2));
  }
}

// Read the whole database from disk.
function readDb() {
  ensureDb();
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch (err) {
    // If the file ever gets corrupted, start fresh instead of crashing.
    console.error('DB read failed, resetting:', err.message);
    return { users: {} };
  }
}

// Write the whole database back to disk.
function writeDb(data) {
  ensureDb();
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// A brand-new blank user record.
function blankUser(userId) {
  return {
    userId,
    name: '',
    level: 1,
    ip: 0,
    streak: 0,
    band: 'beginner',
    mistakes: { grammar: 0, vocab: 0, pron: 0 },
    savedWords: [],
    progress: {},
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Get a user. If they don't exist yet, create and save a blank one.
 * We use a default id of "guest" so the app works even before login.
 */
function getUser(userId = 'guest') {
  const db = readDb();
  if (!db.users[userId]) {
    db.users[userId] = blankUser(userId);
    writeDb(db);
  }
  return db.users[userId];
}

/**
 * Merge new fields into a user and save. Returns the updated user.
 * `patch` can contain any of: name, level, ip, streak, band,
 * mistakes, savedWords, progress.
 */
function saveUser(userId = 'guest', patch = {}) {
  const db = readDb();
  const current = db.users[userId] || blankUser(userId);

  const updated = {
    ...current,
    ...patch,
    // merge nested objects carefully so we don't lose existing data
    mistakes: { ...current.mistakes, ...(patch.mistakes || {}) },
    savedWords: patch.savedWords || current.savedWords,
    progress: { ...current.progress, ...(patch.progress || {}) },
    userId,
    updatedAt: new Date().toISOString(),
  };

  db.users[userId] = updated;
  writeDb(db);
  return updated;
}

/**
 * Add one or more mistakes to the running totals.
 * e.g. addMistakes('guest', { grammar: 1 })
 */
function addMistakes(userId = 'guest', counts = {}) {
  const user = getUser(userId);
  const mistakes = { ...user.mistakes };
  for (const key of ['grammar', 'vocab', 'pron']) {
    if (counts[key]) mistakes[key] += counts[key];
  }
  return saveUser(userId, { mistakes });
}

/** Save a vocabulary word (no duplicates). */
function addSavedWord(userId = 'guest', word, meaning = '') {
  const user = getUser(userId);
  const exists = user.savedWords.some(
    (w) => w.word.toLowerCase() === String(word).toLowerCase()
  );
  if (exists) return user;
  const savedWords = [...user.savedWords, { word, meaning }];
  return saveUser(userId, { savedWords });
}

module.exports = {
  getUser,
  saveUser,
  addMistakes,
  addSavedWord,
};
