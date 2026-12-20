# SaaS Analytics Dashboard

A lightweight full-stack outreach CRM and analytics dashboard for tracking invented local-business leads. Built with FastAPI, SQLAlchemy 2.x, Argon2 + JWT auth, React, Vite, and Recharts.

## What's Included So Far

- **Database layer** (`backend/database.py`): SQLAlchemy 2.x engine supporting SQLite by default and PostgreSQL via `DATABASE_URL`, with SQLite foreign-key enforcement.
- **Data models** (`backend/models.py`): `users` and `leads` tables with indexes scoped by `owner_id`.
- **Auth utilities** (`backend/auth.py`): Argon2 password hashing, 30-minute JWT access tokens, 7-day refresh tokens, and a `get_current_user` FastAPI dependency.
- **Demo seed script** (`backend/seed.py`): Idempotently creates a fake demo account (`demo@example.com` / `DemoPass123!`) with 180 invented outreach leads spread over 6 months, plus a second sample account (`alex@example.com` / `AlexPass123!`) for isolation checks.

## Seed the Demo Database

```bash
python -m backend.seed
```

> **Demo Note:** All accounts, businesses, notes, and deal figures in this project are 100% invented fake data for local demonstration. SQLite is used by default, and PostgreSQL works via `DATABASE_URL`.
