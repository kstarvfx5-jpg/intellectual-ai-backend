/**
 * server.js
 * -------------------------------------------------------------
 * The main entry point. Run it with:  node server.js
 *
 * It sets up, in order:
 *   1. Environment variables (.env)
 *   2. CORS  (lets your HTML frontend call this API)
 *   3. JSON body parsing
 *   4. Rate limiting (stops abuse / runaway API bills)
 *   5. The routes from routes/ai.js and routes/user.js
 *   6. A 404 handler and a central error handler
 * -------------------------------------------------------------
 */

// 1) Load .env into process.env. Must be first.
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const aiRoutes = require('./routes/ai');
const userRoutes = require('./routes/user');

const app = express();
const PORT = process.env.PORT || 3000;

// --- 2) CORS ---------------------------------------------------
// ALLOWED_ORIGINS in .env decides which website may call this API.
// "*" allows everyone (fine for local testing).
const originsRaw = process.env.ALLOWED_ORIGINS || '*';
const allowAll = originsRaw.trim() === '*';
const allowedOrigins = originsRaw.split(',').map((s) => s.trim());

app.use(
  cors({
    origin(origin, callback) {
      // Allow tools like curl/Postman (they send no origin), or "*".
      if (allowAll || !origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error('Not allowed by CORS: ' + origin));
    },
  })
);

// --- 3) Body parsing ------------------------------------------
// Accept JSON bodies up to 1 MB.
app.use(express.json({ limit: '1mb' }));

// --- 4) Rate limiting -----------------------------------------
const windowMinutes = Number(process.env.RATE_LIMIT_WINDOW_MINUTES || 1);
const maxRequests = Number(process.env.RATE_LIMIT_MAX || 60);

const limiter = rateLimit({
  windowMs: windowMinutes * 60 * 1000,
  max: maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

// Apply the limit only to /api routes.
app.use('/api', limiter);

// --- 5) Routes ------------------------------------------------
// A simple health check so you can confirm the server is alive.
app.get('/api/health', (req, res) => {
  res.json({ ok: true, message: 'Intellectual AI backend is running.' });
});

app.use('/api', aiRoutes);
app.use('/api', userRoutes);

// --- 6) 404 + error handling ----------------------------------
// Anything that didn't match a route above.
app.use((req, res) => {
  res.status(404).json({ error: 'Not found: ' + req.method + ' ' + req.path });
});

// Central error handler. Every route forwards errors here via wrap().
// We log the full error on the server but send a clean message to the user.
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Something went wrong on the server.',
  });
});

// --- Start ----------------------------------------------------
app.listen(PORT, () => {
  console.log(`\u2705 Intellectual AI backend listening on http://localhost:${PORT}`);
  if (!process.env.GEMINI_API_KEY) {
    console.warn('\u26A0\uFE0F  GEMINI_API_KEY is not set. Add it to your .env file.');
  }
});
