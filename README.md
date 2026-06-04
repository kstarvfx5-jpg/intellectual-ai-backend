# Intellectual AI — Backend

A secure Node.js + Express backend for the Intellectual AI English-speaking
practice app. It keeps your Gemini API key on the server (never in the browser)
and powers the Coach, Journey, Flow, Challenges, Search and Profile features.

## What's inside

```
intellectual-ai-backend/
├── server.js                 # main app: CORS, rate limit, errors, routes
├── package.json
├── .env.example              # copy to .env and fill in your key
├── db.js                     # simple JSON-file database (data/db.json)
├── routes/
│   ├── ai.js                 # /chat /coach /search /correct-sentence /challenge-feedback
│   └── user.js               # /save-progress /profile
├── services/
│   └── aiService.js          # the ONLY file that uses your Gemini key
└── frontend-integration.js   # copy-paste edits for your HTML
```

## Setup — step by step

**1. Install Node.js** (version 18 or newer). Check with:
```
node -v
```

**2. Install the packages** (run this inside the project folder):
```
npm install
```

**3. Create your .env file** from the example:
```
cp .env.example .env       # on Windows: copy .env.example .env
```
Open `.env` and paste a fresh Gemini key into `GEMINI_API_KEY`.
Get one free at https://aistudio.google.com/apikey

> ⚠️ The key that was hardcoded in your HTML is now public.
> Delete it in Google AI Studio and use a new one here.

**4. Start the server:**
```
npm start
```
You should see:
```
✅ Intellectual AI backend listening on http://localhost:3000
```

**5. Test it** in a browser or terminal:
```
curl http://localhost:3000/api/health
```

## The API

| Method | Route                     | Body                                   | Purpose                         |
|--------|---------------------------|----------------------------------------|---------------------------------|
| POST   | /api/coach                | `{ message, history, userId }`         | Coach page chat                 |
| POST   | /api/chat                 | `{ system, message, history, userId }` | Journey/Flow session chat       |
| POST   | /api/search               | `{ query }`                            | AI Search                       |
| POST   | /api/correct-sentence     | `{ sentence, userId }`                  | Correction (Hindi + English)    |
| POST   | /api/challenge-feedback   | `{ challengeType, message, history }`  | Challenge host + feedback       |
| POST   | /api/save-progress        | `{ userId, level, ip, mistakes, ... }` | Save user progress              |
| GET    | /api/profile?userId=guest | —                                      | Read profile + stats            |

`challengeType` is one of: `grammar`, `vocab`, `daily`, `weekly`, `boss`.

Coach/chat/correct replies keep your app's format: a natural reply, then
`✅ Better: <fix>`, then `💡 <reason in Hindi + English>`, and a hidden
`[[m:grammar|vocab|pron|none]]` tag your `processReply()` already understands.

## Connect your frontend

Open `frontend-integration.js` — it shows the exact functions to delete from
your HTML (the exposed key + Gemini plumbing) and the small replacements to
paste in. Your UI logic (`processReply`, mistake book, IP, voice) is untouched.

## Security notes
- The API key lives only in `.env` on the server. Never commit `.env` to git.
- CORS is locked to `ALLOWED_ORIGINS`. Set it to your real domain in production.
- Rate limiting protects you from abuse and runaway API bills.
- All errors are caught and returned as clean JSON.

## Moving to SQLite later (optional)
`db.js` exposes `getUser`, `saveUser`, `addMistakes`, `addSavedWord`. If you
outgrow the JSON file, reimplement just those four functions with SQLite —
the routes won't need any changes.
