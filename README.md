# SaaS Analytics Dashboard

A lightweight full-stack outreach CRM and analytics dashboard for tracking invented local-business leads. Built with FastAPI, SQLAlchemy 2.x, Argon2 + JWT auth, React, Vite, and Recharts.

## Quick Start (Local Demo)

```bash
cp .env.example .env
pip install -r requirements.txt
cd frontend && pnpm install && cd ..
./scripts/start_demo.sh
```

Then open `http://localhost:5173` and click **Fill demo credentials** to sign in as `demo@example.com` (`DemoPass123!`).

## API Endpoints

Every lead and stats query is strictly scoped to the authenticated user (`current_user.id`). Accessing another user's lead returns `404`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Service health check |
| `GET` | `/meta` | Available lead statuses and categories |
| `POST` | `/auth/register` | Create an account and return access + refresh JWTs |
| `POST` | `/auth/login` | Sign in with email and password |
| `POST` | `/auth/refresh` | Exchange a refresh token for a new token pair |
| `GET` | `/auth/me` | Return the signed-in user profile |
| `GET` | `/leads` | Search, filter (`status`, `category`), and paginate leads |
| `POST` | `/leads` | Create a new lead |
| `GET` | `/leads/{id}` | Fetch one owned lead |
| `PATCH` | `/leads/{id}` | Update an owned lead |
| `DELETE` | `/leads/{id}` | Delete an owned lead |
| `GET` | `/stats/overview` | SQL-aggregated KPI totals and win rate |
| `GET` | `/stats/trend?days=90&bucket=day` | SQL `GROUP BY` lead volume over time (`day` or `week`) |
| `GET` | `/stats/by-category` | SQL `GROUP BY` counts and deal values by category |
| `GET` | `/stats/by-status` | SQL `GROUP BY` funnel counts across pipeline stages |

## Backend Tests

```bash
python -m pytest -v --cov=backend --cov-report=term-missing
```

Latest run: **7 passed in 1.11s** with **94% backend coverage** (covering auth/refresh flows, CRUD validation, search/filter/pagination, strict cross-user `404` isolation, exact SQL `GROUP BY` aggregation checks, and idempotent seeding).

## Frontend

Built with React 19, Vite 6, and Recharts (responsive down to 390px mobile width):

- Auth screen with Sign In / Register tabs and a one-click **Fill demo credentials** helper
- Protected app shell with collapsible mobile sidebar
- Analytics Dashboard with 4 KPI cards, 3 SQL-backed Recharts charts (Trend area chart with `30d` / `90d` / `180d` selector, Pipeline by Status bar chart, Leads by Category donut chart), and recent activity table
- Leads Directory with debounced search, status/category filters, pagination, Add/Edit modal with client-side validation, and Delete confirmation modal

```bash
cd frontend
pnpm install
pnpm run build
pnpm run smoke
```

Latest production build: **built in 1.70s** (`dist/index.html` 0.42 kB, CSS 11.92 kB, JS 689.74 kB; smoke check passed).

## Demo Seed

```bash
python -m backend.seed
```

Creates the clearly fake demo account (`demo@example.com` / `DemoPass123!`) with 180 invented leads across 6 months, plus a second sample account (`alex@example.com` / `AlexPass123!`) for isolation testing.

> **Demo Note:** All accounts, businesses, notes, and deal figures are 100% invented fake data for local demonstration. SQLite is used by default, and PostgreSQL works via `DATABASE_URL`.
