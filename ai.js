/**
 * routes/ai.js
 * -------------------------------------------------------------
 * All AI-powered endpoints. Each route just:
 *   1. reads the data the frontend sent (req.body)
 *   2. checks it's valid
 *   3. calls the aiService
 *   4. updates the database (mistakes / words) if needed
 *   5. sends JSON back
 *
 * Routes (all are mounted under /api by server.js):
 *   POST /api/chat               generic session chat
 *   POST /api/coach              the Coach page
 *   POST /api/search             AI Search
 *   POST /api/correct-sentence   structured correction (Hindi+English)
 *   POST /api/challenge-feedback challenge host + feedback
 * -------------------------------------------------------------
 */

const express = require('express');
const router = express.Router();

const ai = require('../services/aiService');
const db = require('../db');

// Small helper so we don't repeat try/catch in every route.
// It runs the handler and forwards any error to Express's error handler.
function wrap(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

// If the AI flagged a mistake, record it for that user.
function recordMistake(userId, mistakeType) {
  if (mistakeType && mistakeType !== 'none') {
    const key = mistakeType === 'pron' ? 'pron' : mistakeType === 'vocab' ? 'vocab' : 'grammar';
    db.addMistakes(userId || 'guest', { [key]: 1 });
  }
}

// POST /api/coach  ->  { message, history, userId }
router.post(
  '/coach',
  wrap(async (req, res) => {
    const { message, history = [], userId = 'guest' } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'A "message" string is required.' });
    }
    const result = await ai.coach({ message, history });
    recordMistake(userId, result.mistakeType);
    res.json(result);
  })
);

// POST /api/chat  ->  { system, message, history, userId }
router.post(
  '/chat',
  wrap(async (req, res) => {
    const { system, message, history = [], userId = 'guest' } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'A "message" string is required.' });
    }
    const result = await ai.chat({ system, message, history });
    recordMistake(userId, result.mistakeType);
    res.json(result);
  })
);

// POST /api/search  ->  { query }
router.post(
  '/search',
  wrap(async (req, res) => {
    const { query } = req.body || {};
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'A "query" string is required.' });
    }
    const result = await ai.search({ query });
    res.json(result);
  })
);

// POST /api/correct-sentence  ->  { sentence, userId }
router.post(
  '/correct-sentence',
  wrap(async (req, res) => {
    const { sentence, userId = 'guest' } = req.body || {};
    if (!sentence || typeof sentence !== 'string') {
      return res.status(400).json({ error: 'A "sentence" string is required.' });
    }
    const result = await ai.correctSentence({ sentence });
    recordMistake(userId, result.mistakeType);
    res.json(result);
  })
);

// POST /api/challenge-feedback  ->  { challengeType, message, history, userId }
router.post(
  '/challenge-feedback',
  wrap(async (req, res) => {
    const { challengeType, message = '', history = [], userId = 'guest' } = req.body || {};
    const allowed = ['grammar', 'vocab', 'daily', 'weekly', 'boss'];
    if (!allowed.includes(challengeType)) {
      return res.status(400).json({
        error: `"challengeType" must be one of: ${allowed.join(', ')}.`,
      });
    }
    const result = await ai.challengeFeedback({ challengeType, message, history });
    recordMistake(userId, result.mistakeType);
    // Challenges award +500 IP in your UI; keep the server total in sync.
    if (message) {
      const user = db.getUser(userId);
      db.saveUser(userId, { ip: user.ip + 10 });
    }
    res.json(result);
  })
);

module.exports = router;
