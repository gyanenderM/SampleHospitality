# HavenStay — Sample Hospitality Reservation Module

A production-ready, Booking.com-style hospitality reservation platform built with **TypeScript**, **React + Vite + Vanilla CSS**, **Node.js + Express**, and **SQLite (WAL mode)**. Designed to run completely out of the box with **zero certificates, API keys, or external credentials required**.

## Documentation

- [Software Requirements Specification (SRS)](./docs/REQUIREMENTS.md) — Functional/non-functional requirements, business rules, personas, and test traceability matrix
- [High-Level Design (HLD)](./docs/HLD.md) — System context, deployment topology, component architecture, Mermaid sequence/ER diagrams, security, and scaling roadmap
- [Low-Level Design (LLD)](./docs/LLD.md) — Module map, full SQLite schema & constraints, reservation state machine, core algorithms, REST API v1 contract, error codes, and config reference

## Architecture

```
SampleHospitality/
├── backend/                  # Express + TypeScript REST API (v1)
│   ├── src/
│   │   ├── config/           # Environment-driven configuration
│   │   ├── db/               # SQLite schema, WAL factory, and 90-day seed data
│   │   ├── middleware/       # Request ID tracing, structured logs, error handler
│   │   ├── routes/           # API v1 router + OpenAPI 3.0.3 spec
│   │   ├── services/         # Pricing, property search, atomic reservations, extranet
│   │   └── utils/            # UTC date math, code generators, logger, errors
│   └── tests/                # Vitest + Supertest integration & concurrency tests
├── frontend/                 # React 18 + Vite + TypeScript + Vanilla CSS
│   ├── public/images/        # High-resolution architectural property & room photos
│   └── src/
│       ├── components/       # Navbar, SearchBar, PropertyCard, Footer
│       ├── context/          # Display currency converter (USD / EUR / INR)
│       ├── pages/            # Home, Property Detail, Checkout, My Bookings, Extranet
│       ├── services/         # Typed API client
│       └── styles/           # Responsive design system & print voucher styles
├── Dockerfile                # Multi-stage production container build
└── docker-compose.yml        # Single-command deployment with persistent volume
```

## Core Hospitality Features

### Guest Booking Experience
- **Destination & Availability Search**: Search by city, country, neighborhood, or property name with check-in/check-out dates and adults/children/rooms steppers.
- **Multi-Facet Filtering & Sorting**: Max nightly rate slider, property type, star rating, minimum review score, free cancellation, breakfast included, amenities, and sorting (recommended, price, rating, stars).
- **Room Types & Rate Plans**: Each property offers multiple room categories with Booking.com-style rate plans:
  - **Flexible Standard Rate** — free cancellation up to 48 hours prior, pay at property allowed.
  - **Bed & Breakfast Flexible** — daily breakfast addon, free cancellation up to 24 hours prior.
  - **Non-Refundable Saver** — 15% discount, simulated card hold required.
- **Transparent Dynamic Pricing**: Nightly weekday/weekend rates, promo code validation (`WELCOME10`, `WEEKEND15`, `LONGSTAY20`), 12% VAT/occupancy tax, and city fees.
- **Atomic Reservation Engine**:
  - Uses SQLite `BEGIN IMMEDIATE` transactions with conditional `UPDATE` guards to prevent double-booking under concurrent requests.
  - Supports `Idempotency-Key` headers for safe client retries without duplicate inventory decrements.
  - Generates confirmation codes (`HS-XXXXXX`), 4-digit PINs, payment references (`PAY-DEMO-XXXX`), and printable vouchers.
- **Guest Self-Service (`My Bookings`)**: Look up bookings by Confirmation Code + PIN, modify stay dates/rooms/requests (atomically shifting inventory), or cancel with policy-based refund computation.
- **Guest Reviews**: Submit multi-category reviews (cleanliness, comfort, location, staff, value) that recalculate property scores atomically.

### Property Extranet (`/extranet`)
- **KPI Strip**: Active reservations, net revenue, arrivals today, departures today, and 14-day occupancy percentage.
- **Reservation Operations**: Filter bookings and transition status (`Check In`, `Check Out`, `No-Show`, `Cancel`).
- **Inventory & Rate Calendar**: Click any room/date cell to adjust nightly price, maintenance blocked rooms, minimum stay nights, or `stop_sell` flag.
- **Audit Log**: Inspect every reservation, modification, cancellation, review, and inventory update.

## Seeded Demo Data

- **Properties**: 6 distinct properties across Amalfi, Singapore, Zermatt, Kyoto, Udaipur, and Lisbon with 90 days of inventory.
- **Demo Reservations**:
  - `HS-DEMO01` / PIN `4821` (The Azure Cliff Resort — upcoming stay, ready to modify or cancel)
  - `HS-ARRIVE` / PIN `7319` (Grand Marina Waterfront Hotel — arriving today, ready for Extranet check-in)
- **Promo Codes**: `WELCOME10` (10% off), `WEEKEND15` (15% off, 2+ nights), `LONGSTAY20` (20% off, 4+ nights).

## Quick Start (Local Development)

```bash
# Install dependencies (workspaces)
npm install

# Run backend (port 3001) and frontend (port 5173) concurrently
npm run dev
```

Open `http://localhost:5173` in your browser. The SQLite database is automatically created and seeded on first startup.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start backend & frontend dev servers concurrently |
| `npm run build` | Compile TypeScript backend and build Vite frontend |
| `npm run start` | Run production server (serves API + built frontend SPA on port 3001) |
| `npm run test` | Run backend integration & concurrency test suite |
| `npm run typecheck` | Typecheck both backend and frontend |
| `npm run seed` | Seed database if empty (or `npm --workspace backend run seed -- --reset`) |

## Docker Production Run

```bash
docker compose up --build
```

The production container runs as the non-root `node` user on port `3001` with a built-in `/api/v1/health` check and persistent SQLite volume.

## API Endpoints (`/api/v1`)

- `GET /health` & `GET /ready` — liveness & database readiness checks
- `GET /openapi.json` — OpenAPI 3.0.3 specification
- `GET /destinations` — active destination catalog
- `GET /promos` — active demo promo codes
- `GET /properties` — search available stays with filters & sort
- `GET /properties/:idOrSlug` — property details, live room offers, rate plans, and reviews
- `POST /properties/:id/reviews` — submit guest review
- `POST /quotes` — calculate live stay quote & cancellation deadline
- `POST /reservations` — create reservation (supports `Idempotency-Key`)
- `GET /reservations/lookup` — look up booking by code + PIN or email
- `PATCH /reservations/:code` — modify stay dates, rooms, or requests
- `POST /reservations/:code/cancel` — cancel booking, compute refund, release inventory
- `GET /extranet/overview` — KPI summary
- `GET /extranet/reservations` & `PATCH /extranet/reservations/:code/status` — operations workflow
- `GET /extranet/inventory` & `PATCH /extranet/inventory` — inventory & rate calendar
- `GET /extranet/audit-logs` — audit trail

## Production Notes

- **Security**: Includes `helmet`, configurable CORS, rate limiting, strict Zod input validation, sanitized RFC-7807-style error responses, parameterized SQL statements, and request ID correlation (`X-Request-Id`).
- **No Credentials / Certs**: Payment handling is explicitly simulated (`pay_at_property` / `demo_card_hold`) and Extranet access is open for demo evaluation. For a live deployment behind TLS, place behind a reverse proxy (Caddy/Nginx/Cloud LB) and add authentication middleware to `/extranet` routes.
