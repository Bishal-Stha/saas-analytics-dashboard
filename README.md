# SaaS Analytics Dashboard

A lightweight full-stack outreach CRM and analytics dashboard for tracking invented local-business leads. Built with **FastAPI**, **SQLAlchemy 2.x**, **Argon2 + JWT auth**, **React 19**, **Vite 6**, and **Recharts**.

> **Honest Note:** This is a local-run demo app. It defaults to SQLite (`sqlite:///./saas_analytics.db`) for zero-setup testing and supports PostgreSQL by setting `DATABASE_URL` in your environment. Every business, account, note, and deal figure is **100% invented fake data**.

## How It Works

```text
React + Vite + Recharts UI (:5173)
  │  Bearer JWT (auto-refresh on 401) via Vite /api proxy
  ▼
FastAPI Backend (:8000)
  │  Argon2 password hashing + strict owner_id scoping (404 on cross-user access)
  │  Real SQL GROUP BY aggregations (never sends all rows to the browser)
  ▼
SQLAlchemy 2.x (SQLite default · PostgreSQL-ready via DATABASE_URL)
```

## Quick Start

```bash
cp .env.example .env
pip install -r requirements.txt
cd frontend && pnpm install && cd ..
./scripts/start_demo.sh
```

Open `http://localhost:5173` and click **Fill demo credentials** to sign in as the fake demo account:

- **Demo account:** `demo@example.com` / `DemoPass123!` (180 invented leads across 6 months)
- **Second sample account:** `alex@example.com` / `AlexPass123!` (24 separate leads for checking isolation)

To seed the database on its own:

```bash
python -m backend.seed
```

## Live Demo & Deployment

- **Live Frontend (Vercel):** https://saas-analytics-dashboard-ui.vercel.app
- **Browser Demo Mode:** When `VITE_API_URL` is unset on a hosted domain (or if the local backend is unreachable), `frontend/src/demoBackend.js` automatically activates an in-browser `localStorage` backend seeded with `demo@example.com` / `DemoPass123!` and 180 leads across 6 months—supporting registration, login, CRUD, and live Recharts aggregations with zero `"Failed to fetch"` errors.
- **Frontend API Config:** `frontend/src/api.js` reads `import.meta.env.VITE_API_URL` (falling back to `/api` for the local Vite dev proxy). When connecting the Vercel frontend to a hosted backend, set `VITE_API_URL` in Vercel Environment Variables to your backend's public URL (without a trailing slash) and redeploy.

### Deploy Backend on Render

This repo includes a `render.yaml` Blueprint that provisions a Python web service (`uvicorn backend.main:app --host 0.0.0.0 --port $PORT`, health check `/health`) and a managed PostgreSQL database (`DATABASE_URL` + auto-generated `JWT_SECRET_KEY`):

1. Create a new **Blueprint** in Render pointing to this GitHub repository.
2. Update `CORS_ORIGINS` on the Render web service to include your Vercel frontend URL (e.g. `https://saas-analytics-dashboard-ui.vercel.app`).
3. Copy the Render service URL into Vercel as `VITE_API_URL` and redeploy `frontend/`.

### Deploy Backend on Railway

This repo includes `railway.toml` configured for `uvicorn backend.main:app --host 0.0.0.0 --port $PORT` with `/health`:

1. Create a new Railway project from this GitHub repository and add a **PostgreSQL** service.
2. Set `DATABASE_URL`, `JWT_SECRET_KEY`, and `CORS_ORIGINS` (including your Vercel URL) in the service variables.
3. Copy the Railway public domain into Vercel as `VITE_API_URL` and redeploy `frontend/`.

## API Endpoints

Every `/leads` and `/stats/*` endpoint is scoped to `current_user.id`. Accessing another user's lead returns `404`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check |
| `GET` | `/meta` | Available lead statuses and categories |
| `POST` | `/auth/register` | Create an account and issue access + refresh JWTs |
| `POST` | `/auth/login` | Sign in and issue access (30m) + refresh (7d) JWTs |
| `POST` | `/auth/refresh` | Exchange a refresh token for a fresh token pair |
| `GET` | `/auth/me` | Return the signed-in user |
| `GET` | `/leads` | Search, filter (`status`, `category`), and paginate leads |
| `POST` | `/leads` | Create a new lead |
| `GET` | `/leads/{id}` | Get one owned lead |
| `PATCH` | `/leads/{id}` | Update an owned lead |
| `DELETE` | `/leads/{id}` | Delete an owned lead |
| `GET` | `/stats/overview` | SQL-aggregated KPI totals, win rate, pipeline & won value |
| `GET` | `/stats/trend?days=90&bucket=day` | SQL `GROUP BY` lead volume (`day` or `week` buckets) |
| `GET` | `/stats/by-category` | SQL `GROUP BY` lead counts and deal values by category |
| `GET` | `/stats/by-status` | SQL `GROUP BY` funnel counts across all 6 stages |

## Features

- **Analytics Dashboard:** 4 KPI cards, 3 SQL-backed Recharts charts (Trend area chart with `30d`/`90d`/`180d` selector, Pipeline by Status bar chart, Leads by Category donut chart), and a recent outreach table.
- **Leads Management:** Debounced search, status/category filters, pagination, Add/Edit modal with client validation, and Delete confirmation dialog.
- **Responsive UI:** Works from desktop down to 390px mobile width with loading, empty, and error states on every view.

## Verification Results

Backend tests:

```bash
python -m pytest -v --cov=backend --cov-report=term-missing
```

- **7 passed in 1.12s** with **94% coverage** (`backend/main.py`: 99%, `backend/models.py`: 100%).
- Covers auth/refresh flows, CRUD validation, search/filter/pagination, strict cross-user `404` isolation, exact SQL `GROUP BY` aggregation accuracy, and idempotent seeding.

Frontend build:

```bash
cd frontend && pnpm run build && pnpm run smoke
```

- **Built in 1.72s** with zero warnings (`index.html` 0.50 kB, CSS 11.92 kB, app JS 240.12 kB, Recharts chunk 447.91 kB).
- Smoke check passed: `2 JS bundle(s), 1 CSS bundle(s).`

CI (`.github/workflows/ci.yml`) runs the sole-`README.md` check, backend `pytest`, and frontend build + smoke check on every push and pull request.
