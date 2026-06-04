/**
 * services/aiService.js
 * -------------------------------------------------------------
 * This is the ONLY file that talks to the Gemini API and the ONLY
 * place the API key is used. The key is read from process.env, so
 * it lives in your .env file on the server and is NEVER sent to the
 * browser. This is the whole point of having a backend.
 *
 * Every function here returns plain data that the routes can send
 * back to the frontend as JSON.
 * -------------------------------------------------------------
 */

const API_BASE = 'https://generativelanguage.googleapis.com';

// Same fallback list your HTML used, so behaviour matches what you have.
const FALLBACK_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash-001',
  'gemini-1.5-flash',
];

// ---- System prompts (the AI's "instructions") -----------------

// Shared rules for every coach-style reply. Note the Hindi+English
// requirement and the hidden [[m:...]] tag your frontend already reads.
const COACH_SYSTEM =
  "You are an upbeat English-speaking coach for an Indian, Hindi-speaking learner. " +
  "Always reply in SIMPLE, clear English. Keep replies short (max 3 sentences). " +
  "If the learner's message has any grammar, word-choice, tense or spelling mistake, " +
  "gently correct it: first reply naturally, then add a new line " +
  "'\u2705 Better: <corrected sentence>' and a new line " +
  "'\uD83D\uDCA1 <one short reason — explain in Hindi first, then English>'. " +
  "If there is no mistake, praise briefly and ask one easy follow-up question. " +
  "Always end with a hidden tag on a new line: [[m:none]] if no mistake, else " +
  "[[m:grammar]], [[m:vocab]] or [[m:pron]] for the main error type.";

// ---- Low level: call Gemini with retries ----------------------

/**
 * Send a Gemini "contents" array and get back the text reply.
 * Tries the preferred model first, then falls back through the list.
 * @param {Array} contents - Gemini-format messages
 * @param {object} opts - { temperature, maxOutputTokens }
 * @returns {Promise<string>}
 */
async function callGemini(contents, opts = {}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is missing. Add it to your .env file.');
  }

  const preferred = process.env.GEMINI_MODEL || FALLBACK_MODELS[0];
  // Build an ordered, de-duplicated list of models to try.
  const models = [preferred, ...FALLBACK_MODELS].filter(
    (m, i, arr) => arr.indexOf(m) === i
  );

  const body = JSON.stringify({
    contents,
    generationConfig: {
      temperature: opts.temperature ?? 0.7,
      maxOutputTokens: opts.maxOutputTokens ?? 300,
    },
  });

  let lastError = 'request failed';

  // Try each API version + model until one works.
  for (const version of ['v1beta', 'v1']) {
    for (const model of models) {
      try {
        const url = `${API_BASE}/${version}/models/${model}:generateContent?key=${key}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
        });

        if (!res.ok) {
          lastError = `Gemini HTTP ${res.status}`;
          continue;
        }

        const data = await res.json();
        const text = (data?.candidates?.[0]?.content?.parts || [])
          .map((p) => p.text || '')
          .join('')
          .trim();

        if (text) return text;
        lastError = 'empty response from model';
      } catch (err) {
        lastError = err.message;
      }
    }
  }

  throw new Error(lastError);
}

// ---- Helper: turn frontend history into Gemini "contents" -----

/**
 * Build the contents array the same way your HTML did.
 * @param {string} systemPrompt - the AI instructions
 * @param {Array}  history - [{ role: 'user'|'model', text }]
 * @param {string} message - the latest user message (optional)
 */
function buildContents(systemPrompt, history = [], message = '') {
  const contents = [
    { role: 'user', parts: [{ text: systemPrompt }] },
    { role: 'model', parts: [{ text: 'Got it! I am ready to coach.' }] },
  ];
  for (const h of history) {
    if (!h || !h.text) continue;
    const role = h.role === 'model' ? 'model' : 'user';
    contents.push({ role, parts: [{ text: h.text }] });
  }
  if (message) contents.push({ role: 'user', parts: [{ text: message }] });
  return contents;
}

/**
 * Pull the structured bits out of a coach reply so the frontend
 * (and the database) can use them. Mirrors your processReply().
 */
function parseReply(reply) {
  const tagMatch = reply.match(/\[\[m:(\w+)\]\]/i);
  const mistakeType = tagMatch ? tagMatch[1].toLowerCase() : 'none';
  const better = (reply.match(/Better:\s*(.+)/i) || [])[1];
  const why = (reply.match(/\uD83D\uDCA1\s*(.+)/) || [])[1];

  return {
    // reply still includes the markers/tag so your existing UI keeps working
    reply: reply.trim(),
    // clean version with the hidden tag removed
    clean: reply.replace(/\[\[m:\w+\]\]/gi, '').trim(),
    mistakeType, // 'none' | 'grammar' | 'vocab' | 'pron'
    better: better ? better.trim() : null,
    why: why ? why.trim() : null,
  };
}

// ---- High level functions used by the routes ------------------

/** Coach page chat (uses the fixed server-side coach system prompt). */
async function coach({ message, history = [] }) {
  const contents = buildContents(COACH_SYSTEM, history, message);
  const reply = await callGemini(contents, { maxOutputTokens: 220 });
  return parseReply(reply);
}

/**
 * Generic chat for Journey/Flow sessions. The frontend builds a
 * `system` string for the specific scene/level and sends it here.
 */
async function chat({ system, message, history = [] }) {
  const sys = system || COACH_SYSTEM;
  const contents = buildContents(sys, history, message);
  const reply = await callGemini(contents, { maxOutputTokens: 250 });
  return parseReply(reply);
}

/** AI Search: answer an English-learning question simply. */
async function search({ query }) {
  const system =
    'You are a helpful English-learning assistant for Indian Hindi-speaking ' +
    'students. Answer the question in SIMPLE English in 3-5 short sentences. ' +
    'If it is about grammar or a word, give one clear example sentence. ' +
    'Where helpful, add a one-line Hindi explanation in (brackets).';
  const contents = buildContents(system, [], query);
  const text = await callGemini(contents, { maxOutputTokens: 300, temperature: 0.5 });
  return { answer: text.trim() };
}

/**
 * Correct a single sentence and return STRUCTURED data
 * (corrected text + Hindi/English explanation + better options).
 * We ask Gemini to reply as JSON and parse it safely.
 */
async function correctSentence({ sentence }) {
  const system =
    'You are an English grammar corrector for Indian Hindi-speaking students. ' +
    'Correct the given sentence. Reply ONLY with valid JSON (no markdown, no ' +
    'backticks) using exactly these keys: ' +
    '{ "original": string, "corrected": string, ' +
    '"mistakeType": "grammar"|"vocab"|"pron"|"none", ' +
    '"explanationEnglish": string (one simple sentence), ' +
    '"explanationHindi": string (same explanation in Hindi), ' +
    '"betterSuggestions": string[] (1-3 more natural ways to say it) }.';

  const contents = buildContents(system, [], `Correct this: "${sentence}"`);
  const raw = await callGemini(contents, { maxOutputTokens: 350, temperature: 0.3 });

  // Strip any accidental ```json fences, then parse.
  const cleaned = raw.replace(/```json|```/g, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    return {
      original: parsed.original || sentence,
      corrected: parsed.corrected || sentence,
      mistakeType: parsed.mistakeType || 'none',
      explanationEnglish: parsed.explanationEnglish || '',
      explanationHindi: parsed.explanationHindi || '',
      betterSuggestions: Array.isArray(parsed.betterSuggestions)
        ? parsed.betterSuggestions
        : [],
    };
  } catch (err) {
    // If the model didn't return clean JSON, degrade gracefully.
    return {
      original: sentence,
      corrected: cleaned,
      mistakeType: 'none',
      explanationEnglish: 'See the corrected sentence above.',
      explanationHindi: '\u090A\u092A\u0930 \u0926\u093F\u092F\u093E \u0917\u092F\u093E \u0938\u0939\u0940 \u0935\u093E\u0915\u094D\u092F \u0926\u0947\u0916\u0947\u0902\u0964',
      betterSuggestions: [],
    };
  }
}

// Challenge "host" prompts — the same ones from your openChallenge().
const CHALLENGE_SYSTEMS = {
  grammar:
    'You are a fun grammar quiz host. Ask ONE short grammar question at a time ' +
    "(fill the blank, choose the correct form, or fix a sentence). After the learner " +
    "answers, say if it's right or wrong with a one-line why, then ask the next " +
    'question. Keep each turn under 3 sentences.',
  vocab:
    'You are a vocabulary coach. Give quick encouraging feedback when the learner ' +
    'uses a new word, plus one short tip on meaning or usage.',
  daily:
    'You are a warm speaking coach. Task: the learner describes their hometown for ' +
    'about a minute. Listen, give encouraging feedback, correct 1-2 mistakes, and ' +
    'ask one follow-up.',
  weekly:
    'You are an interviewer. Ask ONE common interview question at a time and wait. ' +
    "After each answer give brief feedback, then ask the next. Begin with " +
    "'Tell me about yourself.'",
  boss:
    'You are a rapid-fire English coach. Ask quick simple questions one at a time; ' +
    'the learner must answer fast. Give a one-line reaction then the next question. ' +
    'Keep the energy high. After feedback, give a score like "Score: X/10".',
};

/**
 * Challenge feedback. `challengeType` is one of:
 * grammar | vocab | daily | weekly | boss.
 * Pass message='' on the first call to make the AI ask the first question.
 */
async function challengeFeedback({ challengeType, message = '', history = [] }) {
  const base = CHALLENGE_SYSTEMS[challengeType] || CHALLENGE_SYSTEMS.daily;
  const system =
    base +
    " Reply in SIMPLE English. When you correct a mistake, add '\u2705 Better: <fix>' " +
    "and '\uD83D\uDCA1 <reason in Hindi then English>'. Always end with a hidden tag " +
    'on a new line: [[m:none]], [[m:grammar]], [[m:vocab]] or [[m:pron]].';

  const firstTurn = message || 'Begin now and ask me the first question.';
  const contents = buildContents(system, history, firstTurn);
  const reply = await callGemini(contents, { maxOutputTokens: 220 });
  return parseReply(reply);
}

module.exports = {
  coach,
  chat,
  search,
  correctSentence,
  challengeFeedback,
};
