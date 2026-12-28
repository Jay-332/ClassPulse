# ClassPulse — Learning Intelligence Dashboard

A dark-mode EdTech analytics prototype that analyzes fictional student worksheet records to help teachers pinpoint class-wide learning gaps, trace every insight back to original student responses, and view grounded teaching recommendations.

- **Live App (Vercel):** https://classpulse-three-blush.vercel.app
- **Source Code (GitHub):** https://github.com/Jay-332/ClassPulse
- **API Health Check:** https://classpulse-three-blush.vercel.app/api/health

---

## Main Demo Path

Every insight displayed in ClassPulse is calculated live from the underlying worksheet records and links directly back to source data:

```text
Class Learning Gap (Overview)
  → Question Responses (3-pane Source Workbench / Response Inspection Drawer)
  → Original Worksheet / Source Record (WS-01, WS-02, WS-03)
```

---

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript, **Plotly.js (`2.35.2` via CDN)** for interactive trend lines, box & strip plots, student × topic heatmap, error-rate bars, and response breakdowns
- **Backend:** Node.js (`>=18`), Express.js (`4.19.2`), `cors`, `dotenv`
- **Data Store:** Fictional JSON datasets in `backend/data/` (served by default; optional server-side Firebase Firestore adapter in `backend/services/firestoreClient.js` is included when credentials are supplied)
- **AI Layer:** Optional Google Gemini API proxy with a deterministic rule-based recommendation fallback (no API key required)
- **Deployment:** Vercel — static CDN serving `frontend/` + serverless function `api/index.js` wrapping `backend/server.js`

---

## Project Structure

```text
ClassPulse/
├── api/index.js                  # Vercel serverless entrypoint exporting Express app
├── vercel.json                   # Static output (frontend/), /api rewrite, data bundling
├── package.json                  # Root dependencies and start script
├── .env.example                  # Safe environment variable template
├── backend/
│   ├── server.js                 # Express server, CORS, API routes, local static serving
│   ├── data/                     # Fictional Grade 8A demo dataset
│   │   ├── students.json         # 40 students
│   │   ├── worksheets.json       # 3 worksheets
│   │   ├── questions.json        # 15 questions across 5 topics
│   │   └── responses.json        # 575 submitted student responses
│   ├── routes/                   # dashboard, insights, students, worksheets, ai
│   ├── services/                 # analyticsService.js, firestoreClient.js
│   └── utils/calculations.js     # Pure analytics calculations (no hardcoded stats)
└── frontend/
    ├── index.html                # App shell, sidebar, topbar, slide-over drawer
    ├── favicon.svg               # Rounded "C" brand icon
    ├── css/style.css             # Dark-mode SaaS design system
    └── js/                       # api, charts, dashboard, insights, workbench, students, worksheets, app
```

---

## Demo Dataset (`Grade 8A · Mathematics`)

All records are **100% fictional** and visibly labeled **`Demo Dataset`** in the UI:

| File | Records | Contents |
| --- | ---: | --- |
| `backend/data/students.json` | 40 | Student IDs (`STU-8A-01`–`STU-8A-40`), names, roll numbers |
| `backend/data/worksheets.json` | 3 | `WS-01`, `WS-02`, `WS-03` with topics, max marks, and dates |
| `backend/data/questions.json` | 15 | Questions across Fractions, Algebra, Geometry, Decimals, Percentages |
| `backend/data/responses.json` | 575 | Submitted answers, correctness, marks awarded, timestamps |

No dashboard figure is hardcoded — KPIs, charts, trends, and alerts are calculated directly by `backend/utils/calculations.js` from these records.

---

## Run Locally

```bash
# 1. Install dependencies (from repository root)
npm install

# 2. Start the app and API server
npm start
```

Open **http://localhost:5000** in your browser.

### Optional Environment Variables

Copy `.env.example` to `.env` only if you want optional integrations (do not commit `.env`):

- `PORT` — local port (defaults to `5000`; managed automatically on Vercel)
- `GEMINI_API_KEY` — optional; if omitted, `/api/ai/recommendations` uses the rule-based fallback
- `GEMINI_MODEL` — defaults to `gemini-2.5-flash`
- `CORS_ORIGIN` — optional comma-separated origins for cross-origin hosting

---

## API Endpoints

| Method & Endpoint | Description |
| --- | --- |
| `GET /api/health` | Service status, dataset label, active data source, Gemini state |
| `GET /api/dashboard` | KPIs, Priority Insight, worksheet trends, topic comparison, score distribution, alerts |
| `GET /api/insights` | All 5 topics sorted weakest-first |
| `GET /api/insights/:topic` | Topic deep-dive, hardest question, struggling students |
| `GET /api/students` | Roster supporting `search`, `status`, `sortBy`, `sortOrder` |
| `GET /api/students/:id` | Individual student overview, topic breakdown, response log |
| `GET /api/worksheets` | Worksheet list with completion and average marks |
| `GET /api/worksheets/:id` | Original questions, answer keys, submissions, missing students |
| `GET /api/questions/:id/responses` | Question-level traceability to every student's submitted answer |
| `GET /api/ai/recommendations` | Grounded teaching actions (`gemini` or `rule-based` fallback) |

---

Built by [MY NAME]
