# BriefReady — HackTheFuture 2026 (Round 2: The Build)

> "Stop building on guesses. Turn one messy client message into a brief both sides can agree on."
>
> **Core philosophy:** "Proof over polish. No quote from the client, no Confirmed label."

Built by **Team DoomHackers**
- **Team Leader:** Arjun Sharma
- **Members:** Viraj Wakure, Koushik Sanapala, Yash Rathod

## 🚀 Live Demo

**Try BriefReady:** https://briefready-laxm.onrender.com

BriefReady is an AI-powered requirements intelligence platform that transforms project briefs into structured requirements, clarification questions, actionable checklists and project documentation.

---

## Architecture

This live full-stack application runs on **Node.js + Express + TypeScript** serving a **React + Vite + Tailwind CSS** frontend and backed by a real **SQLite** database (`node:sqlite`), server-side **Google Gemini** (`@google/genai` Interactions API), an independent **verbatim quote verification engine**, and **PDFKit** document export.

```text
React + Vite + TypeScript frontend (src/)
        ↓
Express REST API + Zod validation (server/app.ts)
        ↓
Gemini AI extractor (server/extractor.ts) ──► honest deterministic fallback
        ↓
Quote verification engine & vague-word detector (server/verifier.ts)
        ↓
Gap checklist & prioritised question generator
        ↓
SQLite persistence (server/db.ts -> data/briefready.sqlite)
        ↓
PDF export generator (server/pdf.ts)
```

> **Note on runtime stack:** Because the hosted container executes Node.js (`tsx server.ts` / `node server.ts`) on port `3000`, the live backend is implemented with Express, Zod, `node:sqlite`, and PDFKit while preserving clean separation between API routes, verification logic, AI extraction, persistence, and PDF export.

---

## Features Implemented

- **Live Dashboard:** Total briefs, confirmed/unclear/missing counts, checklist completion overview, recent projects, and real activity log computed directly from SQLite.
- **New Brief Composer:** Large editor with live character limit (`12,000`), 5 sample requests (Bakery, 5-Page Blue Site, Vague Request, Mixed Hindi-English, Prompt Injection Test), Clear button, input validation, and privacy warning.
- **Side-by-Side Brief Analysis Workspace:**
  - **Verbatim Source Message Panel:** Preserves exact client wording with clickable highlighted quotes mapped to requirements.
  - **Three-Status Requirement System:**
    - `CONFIRMED` (Green) — allowed only when an exact quote exists verbatim and has no unresolved ambiguity.
    - `UNCLEAR` (Amber) — vague/relative wording (`modern`, `quickly`, `before the festival`, `photos later`) or unverified quotes automatically downgraded.
    - `MISSING` (Red) — critical omitted topics (`Budget`, `Exact deadline`, `Content owner`, `Image responsibility`, `Integrations`, `Definition of done`) marked `To be confirmed`.
  - **Editable 11-Section Project Brief** with Copy Brief support.
  - **Interactive Deliverables Checklist** with task toggle, inline editing, add/remove, and progress tracking persisted in SQLite.
  - **Prioritised Client Questions** grouped by topic or sorted by priority, editable, copy individual or copy all.
- **Saved Briefs Library:** Live search, inline rename, reopen, PDF export, and inline-confirmed delete backed by SQLite.
- **PDF Export:** Server-generated formatted A4 PDF containing the full evidence-backed brief, checklist, and prioritised questions.
- **Dual Theme:** Dark navy default with refined light theme switch (`@custom-variant dark`).
- **Responsible AI & Security:** Server-only API key management, prompt-injection detection isolating client messages strictly as untrusted data, Zod request validation, safe React text rendering, and zero automatic client emails.

---

## REST API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Backend health, SQLite status, and active AI mode |
| `GET` | `/api/briefs` | List saved briefs and recent activity |
| `GET` | `/api/briefs/:id` | Retrieve a single saved brief |
| `POST` | `/api/briefs/analyze` | Extract, verify, and save a brief from a client message |
| `PUT` | `/api/briefs/:id` | Update a brief (re-verifies any `CONFIRMED` quotes server-side) |
| `DELETE` | `/api/briefs/:id` | Permanently delete a saved brief |
| `GET` | `/api/briefs/:id/pdf` | Download a professionally formatted PDF brief |

---

## Official Round 3 Roadmap

1. **Source evidence interaction:** Deepen click-to-highlight traceability between requirement cards and exact original phrases across multi-message threads.
2. **Client reply integration:** Paste follow-up client replies and inspect what changed in the existing brief.
3. **Contradiction detection:** Detect conflicting statements (e.g., `"Build five pages."` vs `"Actually, only one page."`) and display both pieces of evidence side by side.

---

## Local Setup & Commands

```bash
# Install dependencies
npm install

# Run development server (Express API + Vite frontend on port 3000)
npm run dev

# Run automated test suite (10 test cases covering verifier + REST API + PDF export)
npm test

# Type-check & build for production
npm run lint
npm run build

# Start production server
NODE_ENV=production npm start
```

Configure optional environment variables in `.env` (see `.env.example`). When `GEMINI_API_KEY` is omitted, BriefReady automatically runs its clearly labeled deterministic fallback verifier.
