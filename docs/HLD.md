# HavenStay — High-Level Design (HLD)

**Document ID:** `HS-HLD-1.0`  
**Version:** `1.0.0`  
**Status:** Implemented (Baseline)  
**Companion Docs:** [REQUIREMENTS.md](./REQUIREMENTS.md) | [LLD.md](./LLD.md)

---

## 1. Architectural Goals & Principles

HavenStay is designed around five core principles:
1. **Correctness First (Zero Overbooking):** Reservation mutations execute inside serializable atomic database transactions with database-enforced `CHECK` constraints backing application logic.
2. **Code-Only Zero-Credential Portability:** Runs identically on any Node 20+/22+ workstation or Docker host without certificates, secrets, or external SaaS dependencies.
3. **Clear Layer Separation:** Strict separation between HTTP transport/validation, domain services, persistence schema, and React presentation UI.
4. **Immutable Auditability:** Bookings store point-in-time snapshots of room names, rates, and cancellation policies; every operational change appends to an audit log.
5. **Evolution-Ready:** Service boundaries and integer-cent monetary modeling allow straightforward migration from SQLite to PostgreSQL, mock payments to PSP webhooks, and open Extranet to authenticated RBAC.

---

## 2. System Context Diagram

```mermaid
flowchart LR
    Guest["Guest Traveler (Browser)"]
    Staff["Property Manager / Front Desk"]
    Monitor["Container / Ops Health Probe"]

    subgraph System["HavenStay Hospitality Platform"]
        FE["React 18 SPA Frontend"]
        BE["Express REST API v1"]
        DB["SQLite WAL Database"]
    end

    Guest -->|"Search, Book, Manage Booking, Review"| FE
    Staff -->|"KPIs, Check-in/out, Inventory & Rates"| FE
    FE -->|"JSON over HTTP (/api/v1/*)"| BE
    Monitor -->|"GET /api/v1/health & /ready"| BE
    BE -->|"ACID Transactions (better-sqlite3)"| DB
```

---

## 3. Deployment Architecture

HavenStay supports two deployment topologies using the exact same codebase:

### 3.1 Local Development Mode (`npm run dev`)
- **Vite Dev Server** (`:5173`) serves the React SPA with HMR and proxies `/api/*` requests to the backend.
- **Express API Server** (`:3001`, via `tsx watch`) exposes `/api/v1/*` and manages the local SQLite database (`data/havenstay.sqlite`).

### 3.2 Production Single-Container Mode (`docker compose up --build`)
```mermaid
flowchart TB
    Client["Browser / API Client"]
    subgraph Container["Docker Container (node:22-slim, non-root user: node)"]
        Express["Express Server (:3001)"]
        Static["Static SPA Assets (/app/frontend/dist)"]
        API["REST API Router (/api/v1)"]
        SQLite["SQLite WAL File (/app/data/havenstay.sqlite)"]
    end
    Volume[("Persistent Docker Volume: havenstay_data")]

    Client -->|"HTTP :3001"| Express
    Express -->|"API Requests"| API
    Express -->|"UI Routes & Assets"| Static
    API --> SQLite
    SQLite --- Volume
```

- Multi-stage `Dockerfile` compiles backend TypeScript and builds Vite frontend static assets, dropping dev dependencies in the runner image.
- Runs as non-root `node` user with a built-in Docker `HEALTHCHECK` polling `/api/v1/health`.
- Graceful `SIGINT`/`SIGTERM` shutdown drains active HTTP connections and flushes/closes SQLite cleanly.

---

## 4. Component Architecture

### 4.1 Backend Layered Architecture (`backend/src/`)

```mermaid
flowchart TD
    Req["Incoming HTTP Request"] --> Sec["Security Middleware (helmet, cors, rate-limit)"]
    Sec --> Ctx["Request Context (X-Request-Id, JSON Access Log)"]
    Ctx --> Router["Express API Router + Zod Validation"]

    Router --> PropSvc["Property Service (Search, Detail, Reviews)"]
    Router --> PriceSvc["Pricing Service (Quotes, Promos, Taxes, Rules)"]
    Router --> ResSvc["Reservation Service (Create, Lookup, Modify, Cancel, Status)"]
    Router --> ExtSvc["Extranet Service (KPIs, Calendar, Stop-Sell, Audit)"]

    ResSvc --> PriceSvc
    PropSvc --> PriceSvc

    PropSvc --> DB[("SQLite WAL (better-sqlite3)")]
    PriceSvc --> DB
    ResSvc --> DB
    ExtSvc --> DB

    Router --> Err["Centralized Error Handler (RFC-7807-style JSON)"]
```

| Layer | Directory / Files | Responsibility |
| --- | --- | --- |
| **Config** | `src/config/env.ts` | Parses runtime environment variables with safe defaults. |
| **Middleware** | `src/middleware/` | Request ID correlation, structured JSON logging, sanitized error formatting. |
| **Transport / Routes** | `src/routes/apiRouter.ts`, `openapi.ts` | Route definitions, Zod input validation, HTTP status mapping, OpenAPI 3.0.3 spec. |
| **Domain Services** | `src/services/` | Pure business logic, pricing formulas, transactional locking, state machine enforcement, audit logging. |
| **Persistence** | `src/db/schema.ts`, `database.ts`, `seed.ts` | DDL schema, SQLite PRAGMAs (`WAL`, `foreign_keys`, `busy_timeout`), idempotent seeding. |
| **Utilities** | `src/utils/` | UTC date math, cryptographic code/PIN generation, typed `AppError`, structured logger. |

### 4.2 Frontend Architecture (`frontend/src/`)

```mermaid
flowchart LR
    subgraph Pages["Route Pages"]
        Home["HomePage (/)"]
        Detail["PropertyDetailPage (/properties/:idOrSlug)"]
        Checkout["CheckoutPage (/checkout)"]
        Bookings["MyBookingsPage (/bookings)"]
        Extranet["ExtranetPage (/extranet)"]
    end

    subgraph Shared["Shared Components & State"]
        Nav["Navbar & Footer"]
        Search["SearchBar (Guest/Room Stepper)"]
        Card["PropertyCard"]
        FX["CurrencyContext (USD/EUR/INR)"]
        Format["Format Utilities (UTC dates, money)"]
    end

    Client["Typed API Client (src/services/api.ts)"]

    Pages --> Shared
    Pages --> Client
    Client -->|"fetch /api/v1/*"| Backend["Express Backend"]
```

---

## 5. Core End-to-End Interaction Flows

### 5.1 Atomic Reservation Creation (Concurrency & Idempotency Safe)

```mermaid
sequenceDiagram
    autonumber
    participant UI as CheckoutPage
    participant API as Express API (/api/v1/reservations)
    participant Svc as ReservationService
    participant DB as SQLite (WAL)

    UI->>API: POST /reservations (Idempotency-Key + payload)
    API->>API: Validate request body via Zod
    API->>Svc: createReservation(input, idempotencyKey)
    Svc->>DB: BEGIN IMMEDIATE
    Svc->>DB: SELECT by idempotency_key
    alt Duplicate Idempotency-Key found
        Svc-->>API: Return existing reservation (idempotentReplay: true)
        API-->>UI: 200 OK
    else New booking
        Svc->>Svc: buildPriceQuote (verify stop_sell, min_stay, occupancy, promo, taxes)
        loop For each stayDate in [checkIn, checkOut)
            Svc->>DB: UPDATE room_inventory SET reserved_rooms += rooms WHERE available >= rooms AND stop_sell = 0
            alt 0 rows updated (race/sold out)
                Svc->>DB: ROLLBACK
                Svc-->>API: AppError 409 CONFLICT
                API-->>UI: 409 Conflict JSON
            end
        end
        opt Promo code applied
            Svc->>DB: UPDATE promo_codes SET used_count += 1
        end
        Svc->>DB: INSERT INTO reservations (snapshot + code + PIN)
        Svc->>DB: INSERT INTO audit_logs (RESERVATION_CREATED)
        Svc->>DB: COMMIT
        Svc-->>API: Serialized reservation (idempotentReplay: false)
        API-->>UI: 201 Created + Confirmation Voucher
    end
```

### 5.2 Reservation Modification Flow

```mermaid
sequenceDiagram
    autonumber
    participant UI as MyBookingsPage
    participant API as PATCH /api/v1/reservations/:code
    participant DB as SQLite (WAL)

    UI->>API: PATCH (pinCode, new checkIn/checkOut/rooms/notes)
    API->>DB: BEGIN IMMEDIATE
    API->>DB: Lookup & verify PIN + modifiable status
    alt Only notes / arrival time changed
        API->>DB: UPDATE reservation metadata + status='MODIFIED'
        API->>DB: INSERT audit log & COMMIT
        API-->>UI: 200 OK (priceDeltaCents: 0)
    else Dates or room count changed
        API->>API: Re-quote with credit-back for old held inventory
        API->>DB: Release old stayDates inventory
        API->>DB: Atomically reserve new stayDates inventory
        alt Any new date unavailable
            API->>DB: ROLLBACK (old booking preserved intact)
            API-->>UI: 409 Conflict
        else All new dates reserved
            API->>DB: UPDATE reservation totals/breakdown + status='MODIFIED'
            API->>DB: INSERT audit log & COMMIT
            API-->>UI: 200 OK (priceDeltaCents)
        end
    end
```

### 5.3 Cancellation & Refund Flow

```mermaid
sequenceDiagram
    autonumber
    participant UI as MyBookingsPage / Extranet
    participant API as POST /reservations/:code/cancel
    participant DB as SQLite (WAL)

    UI->>API: Cancel request (PIN for guest / actor=extranet)
    API->>DB: BEGIN IMMEDIATE
    API->>DB: Verify status in (CONFIRMED, MODIFIED)
    API->>API: computeRefundCents (policy snapshot vs now UTC)
    API->>DB: Release reserved_rooms for every night in [checkIn, checkOut)
    API->>DB: UPDATE reservations SET status='CANCELLED', refund_cents, payment_status
    API->>DB: INSERT audit_logs (RESERVATION_CANCELLED)
    API->>DB: COMMIT
    API-->>UI: 200 OK (reservation + refundCents)
```

---

## 6. High-Level Data Model (ER Diagram)

```mermaid
erDiagram
    PROPERTIES ||--o{ ROOM_TYPES : "has"
    PROPERTIES ||--o{ REVIEWS : "receives"
    PROPERTIES ||--o{ RESERVATIONS : "hosts"
    ROOM_TYPES ||--o{ RATE_PLANS : "offers"
    ROOM_TYPES ||--o{ ROOM_INVENTORY : "tracks_daily"
    ROOM_TYPES ||--o{ RESERVATIONS : "booked_for"
    RATE_PLANS ||--o{ RESERVATIONS : "priced_by"
    PROMO_CODES ||--o{ RESERVATIONS : "discounts"

    PROPERTIES {
        text id PK
        text slug UK
        text name
        text property_type
        int star_rating
        text city
        text country
        real review_score
        int review_count
    }

    ROOM_TYPES {
        text id PK
        text property_id FK
        text name
        int total_inventory
        int base_rate_cents
        int max_adults
        int max_children
    }

    RATE_PLANS {
        text id PK
        text room_type_id FK
        text code
        text meal_plan
        real price_multiplier
        int fixed_addon_cents
        int is_refundable
        int free_cancellation_hours
    }

    ROOM_INVENTORY {
        text room_type_id PK,FK
        text stay_date PK
        int total_rooms
        int reserved_rooms
        int blocked_rooms
        int price_cents
        int stop_sell
        int min_stay_nights
    }

    RESERVATIONS {
        text id PK
        text confirmation_code UK
        text pin_code
        text idempotency_key UK
        text status
        text check_in
        text check_out
        int total_cents
        int refund_cents
    }

    PROMO_CODES {
        text code PK
        int discount_percent
        int max_discount_cents
        int min_nights
        int used_count
    }

    REVIEWS {
        text id PK
        text property_id FK
        text reservation_id UK
        real overall_score
    }

    AUDIT_LOGS {
        int id PK
        text entity_type
        text entity_id
        text action
        text actor
        text created_at
    }
```

---

## 7. Cross-Cutting Concerns

### 7.1 Security Posture
- **Zero Secrets in Source:** No API keys, private keys, or TLS certificates committed or required.
- **Boundary Validation:** Every API request is strictly validated with Zod (`min`, `max`, regex ISO dates, 4-digit PINs, enum whitelists).
- **SQL Injection Immunity:** All SQL statements use parameterized bindings (`?` / `@named`).
- **HTTP Hardening:** `helmet` security headers, `x-powered-by` disabled, configurable CORS origins, JSON body limit (`1mb`), and rate limiting (`300 req/min` default).
- **Error Hygiene:** Internal stack traces are never returned to clients; errors include a correlation `requestId`.

### 7.2 Reliability & Fault Tolerance
- SQLite runs with `journal_mode = WAL`, `synchronous = NORMAL`, `foreign_keys = ON`, and `busy_timeout = 5000ms` so concurrent reads never block writes and brief lock contention retries cleanly.
- Conditional `UPDATE` statements + table-level `CHECK` constraints provide defense-in-depth against double-booking bugs.
- Graceful shutdown ensures zero torn writes during container restarts.

### 7.3 Observability
- Every HTTP request receives or propagates an `X-Request-Id` header.
- Structured single-line JSON logs capture timestamp, log level, `requestId`, HTTP method, path, status code, and duration in milliseconds.

---

## 8. Evolution Roadmap (Scaling to Multi-Region Production)

| Stage | Current Baseline | Production Scale Target |
| --- | --- | --- |
| **Database** | Embedded SQLite WAL (single writer node) | Managed PostgreSQL with `SERIALIZABLE` or `SELECT ... FOR UPDATE` inventory locking + read replicas for search. |
| **Search** | SQL filtering + per-stay inventory evaluation | Dedicated search index (OpenSearch/Elasticsearch) synced via CDC/events, with live pricing check at checkout. |
| **Inventory Holds** | Direct atomic booking on submit | Optional Redis/DB TTL temporary holds (`15 min` checkout timer) with background expiry sweeper. |
| **Auth & Security** | PIN lookup + open Extranet demo | OIDC/JWT guest accounts, SSO/RBAC for Extranet, WAF & managed TLS termination. |
| **Payments** | Mock references (`PAY-DEMO-*`) | PSP integration (Stripe/Adyen) with idempotent PaymentIntent + webhook reconciliation. |
| **Async Events** | Synchronous `audit_logs` writes | Transactional Outbox → Kafka/PubSub for email/SMS confirmations, analytics, and OTA channel sync. |
