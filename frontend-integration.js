/* =================================================================
   HOW TO CONNECT YOUR HTML FRONTEND TO THIS BACKEND
   =================================================================
   Your app currently talks to Gemini directly with an exposed key.
   We replace that with calls to YOUR backend. The good news:
   your reply format ("Better:", "💡", "[[m:..]]") stays the same,
   so processReply(), updateMistakeBook(), updateVoiceCoach(), the
   IP counter and speak() ALL keep working untouched.

   You only change a few functions inside the <script> of your HTML.
   ================================================================= */


/* -----------------------------------------------------------------
   STEP 1 — DELETE the exposed key + old Gemini plumbing.

   In your HTML, delete these (lines ~954–1004):
     - const GEMINI_KEY = '...'
     - const API_BASE   = '...'
     - const FALLBACK_MODELS = [...]
     - let DISCOVERED = null
     - async function discoverModel(){...}
     - async function tryGen(...){...}
     - async function generate(...){...}
     - async function callGemini(...){...}

   Then go to Google AI Studio and DELETE that leaked key.
   ----------------------------------------------------------------- */


/* -----------------------------------------------------------------
   STEP 2 — ADD this near the top of your <script>.
   Point it at your backend. Use localhost while testing; change to
   your real server URL when you deploy.
   ----------------------------------------------------------------- */
const API_URL = 'http://localhost:3000';   // e.g. 'https://api.yourdomain.com' in production
const USER_ID = 'guest';                   // later: set this to the logged-in user's id


/* -----------------------------------------------------------------
   STEP 3 — REPLACE callGemini() with this. Used by the Coach page.
   It returns the raw reply (with the hidden tag), so your existing
   processReply(text, reply) keeps working exactly as before.
   ----------------------------------------------------------------- */
async function callGemini(userText) {
  const res = await fetch(API_URL + '/api/coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: userText, history, userId: USER_ID }),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e.error || ('HTTP ' + res.status));
  }
  const data = await res.json();
  return data.reply;   // contains "Better:/💡/[[m:..]]" — processReply handles it
}


/* -----------------------------------------------------------------
   STEP 4 — REPLACE sessionReply() with this. Used by Journey levels,
   Flow scenes AND Challenges (because buildSessionSystem() already
   returns sessionCtx.sys for challenges). One change covers all three.
   ----------------------------------------------------------------- */
async function sessionReply(userText) {
  const res = await fetch(API_URL + '/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system: buildSessionSystem(),   // your existing function builds the scene prompt
      history: sessionHistory,
      message: userText,
      userId: USER_ID,
    }),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e.error || ('HTTP ' + res.status));
  }
  const data = await res.json();
  return data.reply;
}

/* That's the minimum needed. handleSession(), openChallenge(),
   sendToCoach(), processReply(), speak() — none of them change. */


/* =================================================================
   OPTIONAL EXTRAS — wire up the rest of your features
   ================================================================= */

/* AI Search (your Search/Journey search box) */
async function aiSearch(query) {
  const res = await fetch(API_URL + '/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const data = await res.json();
  return data.answer;   // a simple-English answer string
}

/* Mistake correction with Hindi + English explanation.
   Great for the Voice Coach "Why?" panel. Returns structured data. */
async function correctSentence(sentence) {
  const res = await fetch(API_URL + '/api/correct-sentence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sentence, userId: USER_ID }),
  });
  return res.json();
  /* shape:
     { original, corrected, mistakeType,
       explanationEnglish, explanationHindi, betterSuggestions: [] } */
}

/* Save progress to the server (call after sessions / when stats change).
   Replaces relying only on localStorage. */
async function saveProgress() {
  await fetch(API_URL + '/api/save-progress', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: USER_ID,
      name: userName,            // your existing variables
      level: CURRENT_PROGRESS,
      ip: ip,
      mistakes: mistakes,        // { grammar, pron, vocab }
      band: bandFromScore ? undefined : undefined, // set if you track it
    }),
  });
}

/* Load profile from the server (call once on app start). */
async function loadProfile() {
  const res = await fetch(API_URL + '/api/profile?userId=' + USER_ID);
  const p = await res.json();
  // Example: restore counters into your UI
  if (p) {
    ip = p.ip || 0;
    mistakes.grammar = p.mistakes?.grammar || 0;
    mistakes.pron = p.mistakes?.pron || 0;
    mistakes.vocab = p.mistakes?.vocab || 0;
    if (typeof updateMistakeBook === 'function') updateMistakeBook();
    if (typeof addIP === 'function') addIP(0);
  }
  return p;
}
