/**
 * routes/user.js
 * -------------------------------------------------------------
 * User data endpoints (no AI here, just the database).
 *
 * Routes (mounted under /api):
 *   POST /api/save-progress   save level, IP, streak, words, etc.
 *   GET  /api/profile         read a user's profile + stats
 * -------------------------------------------------------------
 */

const express = require('express');
const router = express.Router();
const db = require('../db');

function wrap(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

// POST /api/save-progress
// Body can include any of: userId, name, level, ip, streak, band,
// mistakes, savedWords, progress.
router.post(
  '/save-progress',
  wrap(async (req, res) => {
    const body = req.body || {};
    const userId = body.userId || 'guest';

    // Only let the frontend update known, safe fields.
    const patch = {};
    for (const field of [
      'name',
      'level',
      'ip',
      'streak',
      'band',
      'mistakes',
      'savedWords',
      'progress',
    ]) {
      if (body[field] !== undefined) patch[field] = body[field];
    }

    const updated = db.saveUser(userId, patch);
    res.json({ ok: true, profile: updated });
  })
);

// GET /api/profile?userId=guest
router.get(
  '/profile',
  wrap(async (req, res) => {
    const userId = req.query.userId || 'guest';
    const user = db.getUser(userId);
    res.json(user);
  })
);

module.exports = router;
