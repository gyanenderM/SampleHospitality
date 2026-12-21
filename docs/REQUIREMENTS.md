# HavenStay — Software Requirements Specification (SRS)

**Document ID:** `HS-SRS-1.0`  
**Version:** `1.0.0`  
**Status:** Implemented (Baseline)  
**Scope:** Full-Stack Hospitality Reservation Module (Booking.com-style)  
**Deployment Profile:** Zero certificates, zero external API keys, code-only local & containerized execution

---

## 1. Purpose & Scope

This document defines the functional, non-functional, business-rule, and acceptance requirements for **HavenStay**, a sample production-ready hospitality reservation platform modeled after standard online travel agency (OTA) and property management reservation modules such as Booking.com.

### 1.1 Objectives
- Provide an end-to-end guest booking flow from destination search and dynamic filtering through transparent pricing, checkout, confirmation voucher generation, and self-service booking management.
- Provide a property operations (**Extranet**) console for managing reservations, daily room inventory, dynamic rates, minimum-stay restrictions, stop-sell controls, and audit trails.
- Guarantee **zero overbooking** under concurrent booking requests and safe retries via **idempotency**.
- Run completely out of the box with no external databases, certificates, payment gateways, or secrets required.

### 1.2 In Scope
- Multi-property catalog (hotels, resorts, boutique stays, apartments, villas).
- Room categories with occupancy limits, bed configurations, views, amenities, and physical inventory counts.
- Multiple rate plans per room type (Flexible, Bed & Breakfast, Non-Refundable Saver).
- Date-level inventory matrix (`total_rooms`, `reserved_rooms`, `blocked_rooms`, `price_cents`, `stop_sell`, `min_stay_nights`).
- Promotional discount codes, taxes, and city fee calculation.
- Atomic reservation creation, lookup, modification, cancellation, and refund calculation.
- Multi-criteria guest reviews with live aggregate score recalculation.
- Property Extranet operations, KPI dashboard, and immutable audit log.
- Health/readiness checks, OpenAPI 3.0.3 specification, automated tests, and Docker packaging.

### 1.3 Out of Scope (Demo Baseline)
- Live payment processing / PCI-DSS card vaulting (simulated via `pay_at_property` and `demo_card_hold`).
- User accounts, OAuth/SSO, RBAC, and TLS certificate termination (documented as production hardening extensions).
- Real email/SMS notification delivery.
- Third-party GDS/OTA channel manager XML/HTNG synchronization and webhook fan-out.
- Multi-currency settlement ledger (display currency conversion is client-side across `USD`, `EUR`, `INR`; canonical storage/settlement is `USD`).

---

## 2. User Personas

| Persona | Description | Primary Workflows |
| --- | --- | --- |
| **Leisure / Business Guest** | Traveler searching and booking stays without creating an account. | Search properties, compare rate plans, apply promo code, book room, print voucher. |
| **Returning Guest** | Guest holding a confirmation code and 4-digit PIN. | Look up booking, modify dates/rooms/requests, cancel reservation and inspect refund eligibility. |
| **Reviewer** | Guest sharing feedback on a property. | Submit multi-dimension score (1–10) and written review. |
| **Property Manager / Front Desk** | Operations staff using the Extranet console. | Monitor KPIs, check in/out guests, mark no-shows, manage rates, block rooms for maintenance, toggle stop-sell, review audit trail. |
| **Platform Operator / SRE** | Engineer deploying and monitoring the service. | Probe `/api/v1/health` and `/api/v1/ready`, correlate `X-Request-Id` logs, inspect OpenAPI spec, run Docker container. |

---

## 3. Functional Requirements

### 3.1 Search & Discovery (`FR-SRCH`)

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| `FR-SRCH-01` | Users can search properties by free-text destination matching city, country, property name, or neighborhood (case-insensitive substring). | Must | Implemented |
| `FR-SRCH-02` | Search requires/accepts `checkIn` and `checkOut` ISO dates (`YYYY-MM-DD`), defaulting to `today + 5` / `today + 8` on the UI and `today + 3` / `+2 nights` on the API. | Must | Implemented |
| `FR-SRCH-03` | Users can specify `adults` (≥1), `children` (≥0), and `rooms` (1–10). Only properties with at least one room type that fits occupancy and inventory for *every* night in `[checkIn, checkOut)` are returned. | Must | Implemented |
| `FR-SRCH-04` | Users can filter search results by max/min nightly price, star rating (1–5), property type, minimum guest review score, free cancellation availability, breakfast availability, and required amenities (AND semantics). | Must | Implemented |
| `FR-SRCH-05` | Users can sort results by `recommended` (featured + review score), `price_asc`, `price_desc`, `rating_desc`, and `stars_desc`. | Must | Implemented |
| `FR-SRCH-06` | System exposes popular destination counts (`GET /api/v1/destinations`) for quick one-click filtering. | Should | Implemented |
| `FR-SRCH-07` | Search cards display cover photography, star rating, location/distance, best room/bed preview, perk badges, review score label (`Wonderful`, `Exceptional`, etc.), scarcity indicator (`<= 3 rooms left`), and stay subtotal. | Must | Implemented |

### 3.2 Property Catalog & Room Offers (`FR-PROP`)

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| `FR-PROP-01` | Property detail view is accessible by either `id` or human-readable `slug`. | Must | Implemented |
| `FR-PROP-02` | Detail view displays multi-photo gallery, description, amenities list, check-in/check-out windows, children policy, and pet policy. | Must | Implemented |
| `FR-PROP-03` | Room matrix evaluates live availability, occupancy fit, `stop_sell`, and `min_stay_nights` restrictions per room type for the requested dates, showing explicit unavailability reasons when blocked. | Must | Implemented |
| `FR-PROP-04` | Each room type displays all linked rate plans (`FLEX`, `BB`, `NRF`) with meal plan label, refundability status, exact free-cancellation deadline timestamp, payment method eligibility, nightly average, and stay subtotal. | Must | Implemented |
| `FR-PROP-05` | Users can change dates and guest/room counts directly on the property detail page and refresh live room offers. | Must | Implemented |

### 3.3 Dynamic Pricing, Promotions & Quotes (`FR-PRICE`)

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| `FR-PRICE-01` | Nightly prices are retrieved from `room_inventory` per stay date (defaulting automatically to base rate with `+18%` weekend uplift on Friday/Saturday nights when unseeded). | Must | Implemented |
| `FR-PRICE-02` | Rate plan pricing applies `price_multiplier` (rounded to nearest dollar) plus `fixed_addon_cents` per room per night. | Must | Implemented |
| `FR-PRICE-03` | System provides `POST /api/v1/quotes` returning authoritative server-side nightly breakdown, room subtotal, promo discount, taxable subtotal, VAT/occupancy tax, city fee, grand total, and free cancellation deadline. | Must | Implemented |
| `FR-PRICE-04` | Promo codes validate active status, validity date window, redemption limit (`used_count < max_uses`), minimum stay nights, and minimum room subtotal. | Must | Implemented |
| `FR-PRICE-05` | System lists active demo promo codes via `GET /api/v1/promos`. | Should | Implemented |
| `FR-PRICE-06` | Frontend supports display currency conversion (`USD`, `EUR`, `INR`) while preserving canonical `USD` integer-cent calculations on the backend. | Should | Implemented |

### 3.4 Reservation Creation & Concurrency (`FR-RES`)

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| `FR-RES-01` | `POST /api/v1/reservations` validates all guest fields (name, email, phone, occupancy, payment method) and re-evaluates availability & pricing server-side inside a single atomic database transaction (`BEGIN IMMEDIATE`). | Must | Implemented |
| `FR-RES-02` | Every night in `[checkIn, checkOut)` must satisfy `stop_sell = 0` and `(total_rooms - reserved_rooms - blocked_rooms) >= rooms`. If any night fails, the entire transaction rolls back and returns `409 Conflict`. | Must | Implemented |
| `FR-RES-03` | Two concurrent requests competing for the last remaining room(s) MUST result in exactly one `201 Created` and one `409 Conflict` (zero overbooking). | Must | Implemented |
| `FR-RES-04` | Clients can send an `Idempotency-Key` HTTP header. Duplicate submissions with the same key return `200 OK` with `idempotentReplay: true` and the original reservation without double-decrementing inventory or promo usage. | Must | Implemented |
| `FR-RES-05` | Successful booking generates a unique confirmation code (`HS-XXXXXX`), a 4-digit PIN, and a demo payment reference (`PAY-DEMO-XXXXXXXX`). | Must | Implemented |
| `FR-RES-06` | Reservations persist an immutable snapshot of property name, room name, rate plan name, meal plan, refundability, cancellation policy text, free cancellation deadline, and nightly breakdown JSON. | Must | Implemented |
| `FR-RES-07` | Rate plans where `pay_at_property_allowed = 0` (e.g., Non-Refundable Saver) reject `pay_at_property` requests with `422 Unprocessable Entity`. | Must | Implemented |
| `FR-RES-08` | Frontend displays a confirmation voucher with confirmation code, PIN, price summary, cancellation terms, and print-friendly layout (`@media print`). | Must | Implemented |

### 3.5 Guest Self-Service — My Bookings (`FR-SELF`)

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| `FR-SELF-01` | Guests can retrieve a reservation via `GET /api/v1/reservations/lookup` using `confirmationCode` plus either `pin` or `email`. | Must | Implemented |
| `FR-SELF-02` | Lookup response includes computed `cancellationEligibility` (`canCancel`, `isFreeCancellationEligible`, `estimatedRefundCents`). | Must | Implemented |
| `FR-SELF-03` | Guests can modify dates, room count, guest count, arrival estimate, or special requests (`PATCH /api/v1/reservations/:code`) with valid PIN. When dates or room count change, old inventory is released and new inventory is reserved atomically in one transaction, returning `priceDeltaCents`. | Must | Implemented |
| `FR-SELF-04` | Guests can cancel `CONFIRMED` or `MODIFIED` bookings (`POST /api/v1/reservations/:code/cancel`) with valid PIN, releasing all reserved nights back to inventory and computing refund amount according to policy snapshot. | Must | Implemented |
| `FR-SELF-05` | Already-cancelled, checked-in, or checked-out reservations cannot be cancelled again or modified. | Must | Implemented |

### 3.6 Guest Reviews (`FR-REV`)

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| `FR-REV-01` | Guests can submit a review for a property (`POST /api/v1/properties/:id/reviews`) rating Cleanliness, Comfort, Location, Staff, and Value (1–10), plus headline and comment. | Should | Implemented |
| `FR-REV-02` | Overall review score is calculated as the mean of the five dimension scores (rounded to 1 decimal place). | Should | Implemented |
| `FR-REV-03` | Property aggregate `review_score` and `review_count` update atomically in the same transaction as review insertion. | Should | Implemented |
| `FR-REV-04` | If a `reservationId` is attached, duplicate reviews for the same reservation are rejected with `409 Conflict`. | Should | Implemented |

### 3.7 Property Extranet & Operations (`FR-EXT`)

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| `FR-EXT-01` | Extranet overview (`GET /api/v1/extranet/overview`) computes active reservations, net revenue, arrivals today, departures today, and 14-day occupancy rate (globally or filtered by property). | Must | Implemented |
| `FR-EXT-02` | Staff can list and filter reservations by property, status, and search term (code, guest name, or email). | Must | Implemented |
| `FR-EXT-03` | Staff can transition reservations according to the lifecycle state machine (`CHECKED_IN`, `CHECKED_OUT`, `NO_SHOW`, `CANCELLED`). Marking `NO_SHOW` releases remaining future nights (retaining the first night). | Must | Implemented |
| `FR-EXT-04` | Staff can view a date-by-room inventory & rate matrix (`GET /api/v1/extranet/inventory`) and update nightly price, `blocked_rooms`, `min_stay_nights`, and `stop_sell` (`PATCH /api/v1/extranet/inventory`). | Must | Implemented |
| `FR-EXT-05` | Blocking more rooms than remain unreserved (`blocked + reserved > total`) MUST be rejected with `422 Unprocessable Entity`. | Must | Implemented |
| `FR-EXT-06` | All significant mutations (seed, reservation create/modify/cancel, status transition, review creation, inventory update) write an immutable record to `audit_logs`. | Must | Implemented |

### 3.8 Platform & Operational Endpoints (`FR-OPS`)

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| `FR-OPS-01` | `GET /api/v1/health` returns liveness metadata (`status: "ok"`, service name, version, timestamp). | Must | Implemented |
| `FR-OPS-02` | `GET /api/v1/ready` verifies live database connectivity and returns seeded property count. | Must | Implemented |
| `FR-OPS-03` | `GET /api/v1/openapi.json` serves the OpenAPI 3.0.3 specification. | Should | Implemented |

---

## 4. Business Rules (`BR-*`)

| ID | Rule |
| --- | --- |
| `BR-01` | **Monetary Units:** All server-side amounts are stored and calculated as integer cents (`USD`) to avoid floating-point drift. |
| `BR-02` | **Stay Date Semantics:** Nights are half-open UTC date intervals `[checkIn, checkOut)`. A stay of `2026-12-26` to `2026-12-29` consumes 3 inventory nights: `Dec 26`, `Dec 27`, `Dec 28`. |
| `BR-03` | **Stay Length Limits:** `checkIn >= today (UTC)`, `checkOut > checkIn`, maximum stay length is `30` nights, rooms requested per booking is `1..10`. |
| `BR-04` | **Sellable Inventory Formula:** For any room type and date, `available = total_rooms - reserved_rooms - blocked_rooms`. A room type is sellable for a stay iff `stop_sell = 0`, `nights >= min_stay_nights`, and `min(available) >= roomsRequested` across all nights. |
| `BR-05` | **Weekend Pricing Uplift:** Automatically generated or seeded Friday and Saturday nights apply a `1.18×` multiplier to `base_rate_cents`, rounded to the nearest whole dollar. |
| `BR-06` | **Taxes & Fees:** `taxesCents = round(taxableSubtotalCents * 0.12)` and `cityFeeCents = 450 * rooms * nights` (`$4.50` per room per night). `totalCents = taxableSubtotalCents + taxesCents + cityFeeCents`. |
| `BR-07` | **Promo Discount Cap:** `promoDiscountCents = min(round(roomSubtotalCents * discount_percent / 100), max_discount_cents, roomSubtotalCents)`. |
| `BR-08` | **Free Cancellation Deadline:** Computed in UTC from `checkIn` at the property's `check_in_from` time minus `rate_plan.free_cancellation_hours`. Non-refundable plans set `free_cancellation_until = null`. |
| `BR-09` | **Refund Policy:** `pay_at_property` bookings in `pending` state refund `$0` (payment status becomes `voided`). Pre-paid/authorized refundable bookings cancelled on or before `free_cancellation_until` refund `100%` of `total_cents`. Non-refundable or post-deadline cancellations refund `$0`. |
| `BR-10` | **Inventory Credit on Modification:** When modifying an existing booking's dates or room count, availability checks credit back the reservation's currently held nights before validating the new interval, ensuring guests are not blocked by their own hold. |
| `BR-11` | **Occupancy Limits:** `adults <= max_adults * rooms` and `children <= max_children * rooms`. |

---

## 5. Non-Functional Requirements (`NFR-*`)

| Category | ID | Requirement | Implementation |
| --- | --- | --- | --- |
| **Consistency & Integrity** | `NFR-01` | Zero overbooking under concurrent write traffic; relational integrity enforced at DB layer. | SQLite WAL + `BEGIN IMMEDIATE` + conditional `UPDATE` + `CHECK` constraints + `PRAGMA foreign_keys = ON`. |
| **Idempotency** | `NFR-02` | Retried booking POST requests with identical `Idempotency-Key` must not duplicate charges or inventory decrements. | `UNIQUE` constraint on `reservations.idempotency_key` checked inside transaction. |
| **Security** | `NFR-03` | Input validation, SQL injection prevention, safe HTTP headers, rate limiting, and sanitized errors. | Zod schemas on all inputs, parameterized queries, `helmet`, configurable CORS, `express-rate-limit`, centralized error handler hiding stack traces. |
| **Zero-Credential Setup** | `NFR-04` | Must build, test, and run locally or in Docker without TLS certs, API tokens, or external DB credentials. | Embedded SQLite with auto-schema & auto-seed; simulated payment references. |
| **Observability** | `NFR-05` | Request correlation and structured logging for log aggregation. | `X-Request-Id` header propagation + JSON stdout/stderr access & error logs. |
| **Graceful Lifecycle** | `NFR-06` | Clean termination on container stop without corrupting database files. | `SIGINT`/`SIGTERM` handlers close HTTP server and SQLite connection with 10s failsafe timeout. |
| **Usability & Responsiveness** | `NFR-07` | Functional across desktop (`≥1280px`), tablet (`768–1080px`), and mobile (`≤600px`), with printable confirmation vouchers. | Responsive CSS Grid/Flexbox breakpoints + `@media print` voucher rules. |
| **Performance** | `NFR-08` | Fast local API responses (`<100ms` typical) and compact frontend bundle. | Indexed SQLite queries, WAL mode, Vite production bundling (`~75 kB` gzipped JS). |
| **Maintainability** | `NFR-09` | Strict typing, clear separation of concerns, and automated regression tests. | TypeScript `strict: true` in both workspaces; layered backend architecture; Vitest + Supertest suite. |
| **Accessibility & SEO** | `NFR-10` | Semantic HTML, proper labels/ARIA roles, single `<h1>` per page, title & meta description. | Semantic landmarks, unique interactive IDs, `aria-label` / `role="dialog"` / `role="tablist"`. |

---

## 5.1 Additional Functional Requirements (`FR-EXTN`)

| ID | Requirement | Priority |
| --- | --- | --- |
| `FR-EXTN-01` | **Waitlist & Auto-Notification:** Guests can join a waitlist (`POST /api/v1/waitlist`) for sold-out room types and dates; the system automatically notifies waitlisted guests when a cancellation restores availability. | Should |
| `FR-EXTN-02` | **Loyalty Program & Points Redemption:** Registered guests earn 10 loyalty points per eligible USD spent on completed stays and can redeem accrued points as a checkout discount alongside tax recalculation. | Should |
| `FR-EXTN-03` | **Group Bookings & Roommate Manifest:** Support multi-room corporate/group reservations (>10 rooms) with negotiated contract rates, deposit schedules, and per-room guest name manifests. | Should |
| `FR-EXTN-04` | **Paid Add-On Packages & Upgrades:** Guests can attach optional paid add-ons (airport transfer, spa pass, late checkout, breakfast upgrade) during checkout with itemized tax treatment and confirmation snapshots. | Should |
| `FR-EXTN-05` | **Fiscal Invoice PDF Export:** System generates downloadable, sequentially numbered VAT/GST tax invoices (`GET /api/v1/reservations/:code/invoice.pdf`) suitable for corporate expense reimbursement. | Must |
| `FR-EXTN-06` | **Dynamic Occupancy-Based Yield Pricing:** Automated pricing rules adjust nightly room rates based on real-time occupancy thresholds (e.g., `+15%` when occupancy reaches `80%`) and booking lead time windows. | Could |
| `FR-EXTN-07` | **In-App Guest-to-Property Messaging:** Reservations expose a persistent message thread enabling pre-arrival communication and special-request confirmation between guest and front desk. | Should |
| `FR-EXTN-08` | **Multi-Language Localization (i18n):** Guest-facing UI, property policies, and voucher labels support English, Spanish, French, German, and Hindi with locale-aware date/number formatting. | Could |

---

## 6. Requirements Traceability Matrix (Test Coverage)

| Test Case (`backend/tests/api.test.ts`) | Verified Requirements |
| --- | --- |
| `returns healthy liveness, readiness, and OpenAPI spec` | `FR-OPS-01`, `FR-OPS-02`, `FR-OPS-03` |
| `searches properties with filters and sorting` | `FR-SRCH-01` – `FR-SRCH-05` |
| `calculates accurate quote with promo code, taxes, and city fee` | `FR-PRICE-01` – `FR-PRICE-04`, `BR-06`, `BR-07`, `BR-08` |
| `supports idempotent reservation creation without double-decrementing inventory` | `FR-RES-04`, `NFR-02` |
| `prevents overbooking when concurrent requests compete for the last room` | `FR-RES-02`, `FR-RES-03`, `NFR-01` |
| `modifies reservation dates, atomically moving reserved inventory` | `FR-SELF-03`, `BR-10` |
| `cancels refundable paid reservation with full refund and releases inventory` | `FR-SELF-04`, `BR-09` |
| `enforces stop-sell and minimum stay restrictions updated via Extranet` | `FR-EXT-04`, `BR-04` |
| `transitions reservation status from CONFIRMED to CHECKED_IN to CHECKED_OUT via Extranet` | `FR-EXT-03` |
| `submits a guest review and updates property aggregate review score` | `FR-REV-01` – `FR-REV-03` |

---

## 7. Production Hardening Recommendations (Post-Demo)

When promoting this module from sample/code-only mode to a live public deployment:
1. Terminate TLS at a reverse proxy or managed cloud load balancer (no certs stored in code).
2. Add authentication/authorization (OIDC/JWT + RBAC) in front of `/api/v1/extranet/*`.
3. Migrate the database adapter from SQLite to PostgreSQL (preserving row-level `SELECT ... FOR UPDATE` or serializable transactions on `room_inventory`).
4. Integrate a PCI-compliant PSP (e.g., Stripe/Adyen) using webhook-confirmed payment intents instead of `demo_card_hold`.
5. Add asynchronous email/SMS delivery via a transactional outbox pattern.
