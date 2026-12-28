# GLAD Studio® — Mobile App & PostgreSQL Backend

Dual-role **Client + Founder Cockpit** built with **React Native (Expo Router)**, **Fastify (Node.js + TypeScript)**, and **PostgreSQL 18**.

## Architecture

- `apps/api`: Fastify REST API (`pg` connection pool, HMAC-SHA256 stateless token auth, SQL migrations & seed data, integration test suite).
- `apps/mobile`: Expo React Native app (`expo-router`, typed REST client, GLAD Studio editorial palette `#FBFBF9` / `#0A0A0B` / `#4E6B00`).

## PostgreSQL Schema (`apps/api/src/db/001_init.sql`)

8 normalized tables seeded via `src/db/seed.ts`:
- `users` — 4 Founding Partners (`founder`) + 3 Client Stakeholders (`client`)
- `projects` — `GLAD HMS`, `SettleDesk`, and `Yamuna Infra CRM & Buyer App`
- `milestones` — 4 delivery gates per project (Week 01–03 + 30-day Warranty / Handover)
- `feedback_items` — Staging QA items (`bug`, `change`, `question`) with screen/route refs
- `vault_items` — 100% IP Handover Checklist (`repo`, `cloud`, `docs`, `warranty`)
- `partner_updates` — Chronological studio progress feed
- `leads` — Inbound `/contact`, `cal_booking`, and mobile scope briefs with `< 24h` SLA tracking
- `product_pulses` — Live endpoint checks for `GLAD HMS` and `SettleDesk`

## Quick Start

1. Ensure PostgreSQL is running locally and database `glad_app` exists (configured via `.env` / `DATABASE_URL`).
2. Run migrations and seed initial studio data:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
3. Start the API server (`http://localhost:4002`):
   ```bash
   npm run dev:api
   ```
4. Start the Expo mobile app:
   ```bash
   npm run dev:mobile
   ```
   > Android emulators automatically resolve `localhost:4002` to `10.0.2.2:4002` via `getApiBaseUrl()`.

## Verification Scripts

```bash
npm run typecheck
npm --prefix apps/api run build
npm --prefix apps/api test
```

## Demo Accounts

- **Founders:** `arjun@gladstudio.net`, `jatin@gladstudio.net`, `parth@gladstudio.net`, `somesh@gladstudio.net`
- **Clients:** `nitesh@shriyamunainfra.com` (Yamuna Infra), `director@settledesk.in` (SettleDesk), `ops@vrindavanhospital.in` (GLAD HMS)
