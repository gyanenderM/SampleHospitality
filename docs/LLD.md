# HavenStay — Low-Level Design (LLD)

**Document ID:** `HS-LLD-1.0`  
**Version:** `1.0.0`  
**Status:** Implemented (Baseline)  
**Companion Docs:** [REQUIREMENTS.md](./REQUIREMENTS.md) | [HLD.md](./HLD.md)

---

## 1. Repository & Module Responsibility Map

### 1.1 Backend (`backend/src/`)

| File | Responsibility |
| --- | --- |
| `config/env.ts` | Exports typed immutable `config` (`port`, `host`, `dbPath`, `corsOrigin`, `rateLimitWindowMs`, `rateLimitMax`, `staticDir`, `defaultTaxRate: 0.12`, `cityFeePerRoomNightCents: 450`). |
| `types/domain.ts` | Record interfaces matching DB tables (`PropertyRecord`, `RoomTypeRecord`, `RatePlanRecord`, `RoomInventoryRecord`, `PromoCodeRecord`, `ReservationRecord`, `ReviewRecord`, `AuditLogRecord`) and `PriceQuote`. |
| `db/schema.ts` | Canonical SQLite DDL (`SCHEMA_SQL`) defining all 8 tables, `CHECK` constraints, foreign keys, and secondary indexes. |
| `db/database.ts` | `createDatabase(dbPath, { seed })` — initializes directory, SQLite PRAGMAs, executes schema, optionally seeds data. |
| `db/seed.ts` | `seedDatabase(db, force)` — seeds 6 properties, 17 room types, 51 rate plans, 90 days of inventory, 3 promo codes, reviews, and 2 demo reservations (`HS-DEMO01`, `HS-ARRIVE`). |
| `db/seedCli.ts` | CLI wrapper supporting `--reset` flag. |
| `utils/dates.ts` | UTC-only date utilities (`isValidIsoDate`, `todayUtcIso`, `addDays`, `enumerateStayDates`, `diffNights`, `isWeekendNight`, `computeFreeCancellationUntil`). |
| `utils/codes.ts` | `crypto`-backed generators for confirmation codes (`HS-XXXXXX`, ambiguity-free alphabet), 4-digit PINs, payment refs (`PAY-DEMO-XXXXXXXX`), and prefixed entity IDs. |
| `utils/errors.ts` | `AppError` with static factories: `badRequest` (400), `notFound` (404), `conflict` (409), `unprocessable` (422). |
| `utils/logger.ts` | Structured JSON logger (`info`, `warn`, `error`, `debug`); suppresses non-error noise when `NODE_ENV=test`. |
| `middleware/requestContext.ts` | Propagates/generates `X-Request-Id` and logs method, URL, status, and duration on response `finish`. |
| `middleware/errorHandler.ts` | Maps `AppError`, `ZodError`, and unexpected errors into sanitized JSON `{ error: { code, message, details?, requestId? } }`. |
| `services/pricingService.ts` | `validateStayDates`, `computeRatePlanNightlyCents`, `validatePromoCode`, `ensureInventoryRow`, `buildPriceQuote`. |
| `services/propertyService.ts` | `getDestinations`, `searchProperties`, `getPropertyDetail`, `createReview`. |
| `services/reservationService.ts` | `serializeReservation`, `createReservation`, `lookupReservation`, `modifyReservation`, `cancelReservation`, `transitionReservationStatus`. |
| `services/extranetService.ts` | `getExtranetOverview`, `listExtranetReservations`, `getInventoryCalendar`, `updateInventoryDay`, `listAuditLogs`. |
| `routes/apiRouter.ts` | Express router mounting all `/api/v1/*` endpoints with Zod schemas. |
| `routes/openapi.ts` | Static OpenAPI 3.0.3 JSON specification. |
| `app.ts` | `createApp(db, options)` factory (used by both production server and Supertest integration tests). |
| `server.ts` | Production entrypoint binding HTTP server and registering `SIGINT`/`SIGTERM` graceful shutdown hooks. |

### 1.2 Frontend (`frontend/src/`)

| File | Responsibility |
| --- | --- |
| `types/hospitality.ts` | TypeScript interfaces matching serialized backend API responses. |
| `services/api.ts` | Centralized `fetch` wrapper (`ApiError`, JSON parsing, query serialization, `Idempotency-Key` header support). |
| `utils/format.ts` | Display currency FX conversion (`USD`/`EUR`/`INR`), UTC short date formatter, score labels, meal plan labels, status labels, `createIdempotencyKey()`. |
| `context/CurrencyContext.tsx` | React Context holding selected display currency. |
| `components/Navbar.tsx` | Sticky top bar with brand mark, route links (`Stays`, `My Bookings`, `Property Extranet`), and currency selector. |
| `components/SearchBar.tsx` | Reusable search bar with destination input, date pickers (auto-bumping checkout past checkin), and adults/children/rooms popover stepper. |
| `components/PropertyCard.tsx` | Horizontal search result card with image, star rating, location, room preview, badges, review chip, scarcity indicator, and CTA. |
| `components/Footer.tsx` | Links to OpenAPI spec, health check, and readiness check. |
| `pages/HomePage.tsx` | Hero + search bar + destinations strip + promo strip + multi-facet filters sidebar + sort + results list. |
| `pages/PropertyDetailPage.tsx` | Gallery + overview + amenities + policies + interactive room/rate matrix + guest reviews + review modal. |
| `pages/CheckoutPage.tsx` | Live quote fetch + promo input + guest form + demo payment selector + idempotent submission + printable voucher. |
| `pages/MyBookingsPage.tsx` | Code + PIN lookup + quick demo buttons + reservation summary + modify modal + cancel confirmation modal. |
| `pages/ExtranetPage.tsx` | KPI cards + reservations table (with nowrap codes/dates) + 8-day editable inventory/rate calendar + audit log table. |

---

## 2. Detailed Database Schema (SQLite WAL)

PRAGMAs applied on every connection:
```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
PRAGMA synchronous = NORMAL;
```

### 2.1 `properties`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | e.g., `prop_azure_cliff` |
| `slug` | `TEXT` | `NOT NULL UNIQUE` | URL-friendly identifier |
| `name` | `TEXT` | `NOT NULL` | Display name |
| `property_type` | `TEXT` | `NOT NULL CHECK IN ('hotel','resort','apartment','villa','boutique')` | Category |
| `star_rating` | `INTEGER` | `NOT NULL CHECK BETWEEN 1 AND 5` | Official stars |
| `city`, `country`, `address`, `neighborhood` | `TEXT` | `NOT NULL` | Location metadata |
| `latitude`, `longitude` | `REAL` | `NOT NULL` | Geo coordinates |
| `short_description`, `description` | `TEXT` | `NOT NULL` | Copy |
| `cover_image` | `TEXT` | `NOT NULL` | Local asset path `/images/*.jpg` |
| `gallery_json`, `amenities_json` | `TEXT` | `NOT NULL` | JSON string arrays |
| `check_in_from`, `check_in_until`, `check_out_until` | `TEXT` | `NOT NULL` | `HH:MM` defaults `'15:00'`, `'23:00'`, `'11:00'` |
| `children_policy`, `pets_policy` | `TEXT` | `NOT NULL` | Policy text |
| `review_score` | `REAL` | `NOT NULL DEFAULT 0` | Cached aggregate mean |
| `review_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Cached count |
| `distance_center_km` | `REAL` | `NOT NULL DEFAULT 1.0` | Distance indicator |
| `is_featured` | `INTEGER` | `NOT NULL DEFAULT 0` | Boolean (`0`/`1`) used in recommended sort |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

### 2.2 `room_types`
- PK: `id`; FK: `property_id -> properties(id) ON DELETE CASCADE`.
- Index: `idx_room_types_property(property_id)`.
- Key columns: `name`, `description`, `bed_configuration`, `size_sqm (>0)`, `max_adults (>0)`, `max_children (>=0)`, `total_inventory (>0)`, `base_rate_cents (>0)`, `amenities_json`, `image_url`, `is_smoking_allowed`, `view_type`.

### 2.3 `rate_plans`
- PK: `id`; FK: `room_type_id -> room_types(id) ON DELETE CASCADE`.
- Index: `idx_rate_plans_room_type(room_type_id)`.
- Key columns: `code` (`FLEX`/`BB`/`NRF`), `name`, `description`, `meal_plan CHECK IN ('room_only','breakfast_included','half_board')`, `price_multiplier (>0)`, `fixed_addon_cents (>=0)`, `is_refundable (0/1)`, `free_cancellation_hours`, `prepayment_required`, `pay_at_property_allowed`.

### 2.4 `room_inventory`
- Composite PK: `(room_type_id, stay_date)`.
- FK: `room_type_id -> room_types(id) ON DELETE CASCADE`.
- Index: `idx_room_inventory_date(stay_date)`.
- **Critical Integrity Constraint:** `CHECK (reserved_rooms + blocked_rooms <= total_rooms)`.
- Key columns: `total_rooms (>=0)`, `reserved_rooms (>=0)`, `blocked_rooms (>=0)`, `price_cents (>0)`, `stop_sell (0/1)`, `min_stay_nights (>=1)`.

### 2.5 `promo_codes`
- PK: `code` (uppercase).
- Key columns: `description`, `discount_percent (1..80)`, `max_discount_cents`, `min_nights`, `min_subtotal_cents`, `valid_from`, `valid_until`, `max_uses`, `used_count`, `is_active`.

### 2.6 `reservations`
- PK: `id`; UNIQUE: `confirmation_code`, `idempotency_key`.
- FKs: `property_id`, `room_type_id`, `rate_plan_id`.
- Indexes: `idx_reservations_property_status(property_id, status)`, `idx_reservations_dates(check_in, check_out)`, `idx_reservations_email(guest_email)`.
- Stores guest contact info, occupancy, payment snapshot (`payment_method`, `payment_status`, `payment_reference`), monetary totals (`room_subtotal_cents`, `discount_cents`, `taxes_cents`, `city_fee_cents`, `total_cents`, `refund_cents`, `currency`), immutable snapshot (`property_name`, `room_type_name`, `rate_plan_name`, `meal_plan`, `is_refundable`, `free_cancellation_until`, `cancellation_policy_snapshot`, `nightly_breakdown_json`), lifecycle (`status`, `cancellation_reason`, `cancelled_at`, `created_at`, `updated_at`).

### 2.7 `reviews`
- PK: `id`; UNIQUE: `reservation_id` (nullable); FK: `property_id -> properties(id) ON DELETE CASCADE`.
- Index: `idx_reviews_property(property_id)`.
- Score columns (all `CHECK BETWEEN 1 AND 10`): `score_cleanliness`, `score_comfort`, `score_location`, `score_staff`, `score_value`, `overall_score`.

### 2.8 `audit_logs`
- PK: `id INTEGER PRIMARY KEY AUTOINCREMENT`.
- Index: `idx_audit_logs_created(created_at DESC)`.
- Columns: `entity_type`, `entity_id`, `action`, `actor`, `details_json`, `created_at`.

---

## 3. Reservation State Machine & Payment Transitions

```mermaid
stateDiagram-v2
    [*] --> CONFIRMED: POST /reservations
    CONFIRMED --> MODIFIED: PATCH /reservations/:code (guest)
    MODIFIED --> MODIFIED: PATCH /reservations/:code (guest)
    CONFIRMED --> CANCELLED: Cancel (guest/extranet)
    MODIFIED --> CANCELLED: Cancel (guest/extranet)
    CONFIRMED --> NO_SHOW: Extranet NO_SHOW
    MODIFIED --> NO_SHOW: Extranet NO_SHOW
    CONFIRMED --> CHECKED_IN: Extranet CHECKED_IN
    MODIFIED --> CHECKED_IN: Extranet CHECKED_IN
    CHECKED_IN --> CHECKED_OUT: Extranet CHECKED_OUT
    CANCELLED --> [*]
    NO_SHOW --> [*]
    CHECKED_OUT --> [*]
```

| Current Status | Allowed Next Statuses | Inventory Effect | Payment Status Transition |
| --- | --- | --- | --- |
| `CONFIRMED` | `MODIFIED`, `CHECKED_IN`, `NO_SHOW`, `CANCELLED` | `MODIFIED`: release old, reserve new. `NO_SHOW`: release nights after first. `CANCELLED`: release all nights. | On `CHECKED_IN`: `pending → authorized`. On `CANCELLED`: `pending/authorized → voided`; `paid → refunded` (if full) or `partially_refunded`. |
| `MODIFIED` | `MODIFIED`, `CHECKED_IN`, `NO_SHOW`, `CANCELLED` | Same as above. | Same as above. |
| `CHECKED_IN` | `CHECKED_OUT` | None (rooms remain occupied). | On `CHECKED_OUT`: anything except `refunded` → `paid`. |
| `CHECKED_OUT` | *(terminal)* | None | None |
| `CANCELLED` | *(terminal)* | Already released | None |
| `NO_SHOW` | *(terminal)* | Future nights released | Unchanged |

---

## 4. Core Algorithms

### 4.1 Rate Plan Nightly Price Calculation
```ts
const scaled = Math.round((baseNightlyCents * ratePlan.price_multiplier) / 100) * 100;
return Math.max(1000, scaled + ratePlan.fixed_addon_cents);
```
- Ensures a minimum floor of `$10.00` (`1000` cents) and clean whole-dollar base scaling before adding fixed meal/addon fees.

### 4.2 Lazy Daily Inventory Materialization (`ensureInventoryRow`)
When querying a future date beyond the 90-day pre-seeded horizon:
1. Check `SELECT * FROM room_inventory WHERE room_type_id = ? AND stay_date = ?`.
2. If absent, compute default weekend-adjusted rate (`1.18×` on Fri/Sat UTC) and execute `INSERT OR IGNORE` with `total_rooms = roomType.total_inventory`, `reserved_rooms = 0`, `blocked_rooms = 0`, `stop_sell = 0`, `min_stay_nights = 1`.
3. Re-read and return the persisted row.

### 4.3 Double-Booking Guard (Atomic Conditional Update)
Inside `db.transaction(...).immediate()` (which acquires SQLite's `RESERVED` write lock immediately before reading inventory):
```sql
UPDATE room_inventory
SET reserved_rooms = reserved_rooms + ?
WHERE room_type_id = ?
  AND stay_date = ?
  AND stop_sell = 0
  AND (total_rooms - reserved_rooms - blocked_rooms) >= ?
```
If `result.changes === 0` for any night in the stay interval, an `AppError.conflict('CONCURRENCY_INVENTORY_CONFLICT', ...)` is thrown, causing SQLite to atomically roll back *all* prior updates in the transaction.

### 4.4 Cancellation Refund Calculation (`computeRefundCents`)
```ts
if (payment_method === 'pay_at_property' && payment_status === 'pending') return 0;
if (is_refundable !== 1 || !free_cancellation_until) return 0;
return now.getTime() <= new Date(free_cancellation_until).getTime() ? total_cents : 0;
```

### 4.5 Free Cancellation Deadline (`computeFreeCancellationUntil`)
- Non-refundable plans return `null`.
- Refundable plans parse `property.check_in_from` (`HH:MM`), construct UTC timestamp on `checkIn`, and subtract `ratePlan.free_cancellation_hours`.

---

## 5. REST API v1 Contract Reference

Base path: `/api/v1`  
Error envelope: `{ "error": { "code": "STRING", "message": "Human readable", "details": "...", "requestId": "uuid" } }`

| Method & Path | Input (Query / Body / Header) | Success Response | Error Codes |
| --- | --- | --- | --- |
| `GET /health` | — | `200` `{ status, service, version, timestamp }` | — |
| `GET /ready` | — | `200` `{ status, database, propertiesCount }` | `500` |
| `GET /openapi.json` | — | `200` OpenAPI 3.0.3 JSON | — |
| `GET /destinations` | — | `200` `{ destinations: [{ city, country, propertyCount, image }] }` | — |
| `GET /promos` | — | `200` `{ promos: [{ code, description, discountPercent, maxDiscountCents, minNights, minSubtotalCents }] }` | — |
| `GET /properties` | Query: `destination`, `checkIn`, `checkOut`, `adults`, `children`, `rooms`, `minPrice`, `maxPrice`, `stars` (CSV), `propertyTypes` (CSV), `freeCancellation`, `breakfastIncluded`, `minScore`, `amenities` (CSV), `sortBy` | `200` `{ criteria, total, properties[] }` | `400` |
| `GET /properties/:idOrSlug` | Query: `checkIn`, `checkOut`, `adults`, `children`, `rooms` | `200` `{ property, searchCriteria, rooms[], reviewBreakdown, reviews[] }` | `400`, `404` |
| `POST /properties/:id/reviews` | Body: `{ reservationId?, guestName, guestCountry, travelerType, cleanliness, comfort, location, staff, value, title, comment }` | `201` `{ id, propertyId, overallScore, updatedPropertyScore, updatedReviewCount }` | `400`, `404`, `409` |
| `POST /quotes` | Body: `{ roomTypeId, ratePlanId, checkIn, checkOut, rooms, adults?, children?, promoCode? }` | `200` `{ quote }` | `400`, `404`, `409`, `422` |
| `POST /reservations` | Header: `Idempotency-Key?`. Body: `{ roomTypeId, ratePlanId, checkIn, checkOut, rooms, adults, children, guestFullName, guestEmail, guestPhone, bookingForOther?, estimatedArrivalTime?, specialRequests?, paymentMethod, promoCode? }` | `201` (new) / `200` (replay) `{ reservation, idempotentReplay }` | `400`, `404`, `409`, `422` |
| `GET /reservations/lookup` | Query: `confirmationCode`, `pin?`, `email?` | `200` `{ reservation, cancellationEligibility }` | `400`, `404` |
| `PATCH /reservations/:code` | Body: `{ pinCode, checkIn?, checkOut?, rooms?, adults?, children?, estimatedArrivalTime?, specialRequests? }` | `200` `{ reservation, priceDeltaCents }` | `400`, `404`, `409`, `422` |
| `POST /reservations/:code/cancel` | Body: `{ pinCode, reason? }` | `200` `{ reservation, refundCents }` | `400`, `404`, `409`, `422` |
| `GET /extranet/properties` | — | `200` `{ properties[] }` | — |
| `GET /extranet/overview` | Query: `propertyId?` (`ALL` or ID) | `200` KPI object | — |
| `GET /extranet/reservations` | Query: `propertyId?`, `status?`, `search?` | `200` `{ reservations[] }` (limit 200) | — |
| `PATCH /extranet/reservations/:code/status` | Body: `{ status, reason? }` | `200` `{ reservation }` | `400`, `404`, `409`, `422` |
| `GET /extranet/inventory` | Query: `propertyId`, `startDate?`, `days?` (1–31) | `200` `{ property, dates[], rooms[] }` | `404` |
| `PATCH /extranet/inventory` | Body: `{ roomTypeId, stayDate, priceCents?, blockedRooms?, stopSell?, minStayNights? }` | `200` `{ inventory }` | `400`, `404`, `422` |
| `GET /extranet/audit-logs` | Query: `limit?` (1–200) | `200` `{ logs[] }` | — |

---

## 6. Error Code Catalog

| Error Code | HTTP | Meaning |
| --- | --- | --- |
| `VALIDATION_ERROR` | `400` | Zod schema validation failure (`details` lists offending paths). |
| `INVALID_DATES` / `INVALID_DATE` | `400` | Date string is not a valid `YYYY-MM-DD` calendar date. |
| `CHECK_IN_PAST` | `400` | `checkIn` is earlier than today (UTC). |
| `INVALID_DATE_RANGE` | `400` | `checkOut <= checkIn`. |
| `MAX_STAY_EXCEEDED` | `400` | Stay exceeds 30 nights. |
| `INVALID_ROOMS` | `400` | Requested rooms outside `1..10`. |
| `INVALID_PIN` / `INVALID_EMAIL` | `400` | Lookup/mutation verification mismatch. |
| `VERIFICATION_REQUIRED` | `400` | Neither `pin` nor `email` supplied on lookup. |
| `PROPERTY_NOT_FOUND` / `ROOM_TYPE_NOT_FOUND` / `RATE_PLAN_NOT_FOUND` / `RESERVATION_NOT_FOUND` | `404` | Referenced entity does not exist. |
| `ROUTE_NOT_FOUND` | `404` | Unknown `/api/*` endpoint. |
| `STOP_SELL_ACTIVE` | `409` | Requested date has `stop_sell = 1`. |
| `INSUFFICIENT_INVENTORY` | `409` | Fewer rooms available than requested. |
| `CONCURRENCY_INVENTORY_CONFLICT` | `409` | Conditional inventory update lost a race inside transaction. |
| `ALREADY_CANCELLED` | `409` | Reservation is already in `CANCELLED` status. |
| `REVIEW_EXISTS` | `409` | Duplicate review for same `reservationId`. |
| `OCCUPANCY_EXCEEDED` / `CHILDREN_OCCUPANCY_EXCEEDED` | `400` | Guest count exceeds room capacity × rooms. |
| `MIN_STAY_NOT_MET` | `400` | Stay shorter than date's `min_stay_nights`. |
| `PROMO_NOT_FOUND` / `PROMO_INACTIVE` / `PROMO_OUTSIDE_VALIDITY` / `PROMO_MAX_USES_REACHED` / `PROMO_MIN_NIGHTS_NOT_MET` | `400` | Promo eligibility check failed. |
| `PROMO_MIN_SPEND` | `422` | Room subtotal below the promo's minimum. |
| `PAYMENT_METHOD_NOT_ALLOWED` | `422` | `pay_at_property` attempted on non-refundable/prepayment plan. |
| `RESERVATION_NOT_MODIFIABLE` | `409` | Lifecycle status forbids modification. |
| `RESERVATION_NOT_CANCELLABLE` | `422` | Lifecycle status forbids cancellation. |
| `INVALID_STATUS_TRANSITION` | `422` | Extranet status transition violates state machine. |
| `INVALID_BLOCKED_COUNT` | `422` | `blockedRooms + reservedRooms > totalRooms`. |
| `RATE_LIMITED` | `429` | Rate limiter threshold exceeded. |
| `INTERNAL_SERVER_ERROR` | `500` | Uncaught server exception (details sanitized). |

---

## 7. Configuration Reference (`.env.example`)

| Env Var | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Enables static SPA serving when set to `production`; silences info logs when `test`. |
| `PORT` | `3001` | TCP port for Express server. |
| `HOST` | `0.0.0.0` | Network bind address. |
| `DB_PATH` | `./data/havenstay.sqlite` | Path to SQLite file (or `:memory:` in tests). |
| `CORS_ORIGIN` | `*` | Comma-separated origin allowlist or `*`. |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limiter window in milliseconds. |
| `RATE_LIMIT_MAX` | `300` | Max requests per IP per window on `/api/*`. |
| `STATIC_DIR` | `../frontend/dist` | Path to built Vite frontend bundle served in production. |

---

## 8. Concurrency & Verification Design

Automated tests (`backend/tests/api.test.ts`) spin up isolated `:memory:` SQLite instances via `createDatabase(':memory:', { seed: true })` and `createApp(db, { enableStatic: false, enableRateLimit: false })`, ensuring deterministic, zero-side-effect execution:
- Parallel `Promise.all` reservation requests for `room_kyoto_suite` (`total_inventory = 2`, requesting 2 rooms each) validate exact `[201, 409]` outcomes and `reserved_rooms === total_rooms`.
- Duplicate `Idempotency-Key` submissions verify `[201, 200]`, identical `confirmationCode`, `idempotentReplay: true`, and `reserved_rooms === 1`.
- Modification and cancellation tests inspect raw `room_inventory` rows directly after HTTP calls to assert zero leaked inventory.
