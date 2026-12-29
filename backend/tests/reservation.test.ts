import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppDatabase } from '../src/db/database.js';
import { addPromo, book, day, quote, reserved, ROOM, setInventory, setup } from './helpers.js';

let db: AppDatabase;
let app: ReturnType<typeof setup>['app'];

const count = () => (db.prepare('SELECT COUNT(*) AS n FROM reservations').get() as { n: number }).n;
const usedCount = () =>
  (db.prepare("SELECT used_count AS n FROM promo_codes WHERE code = 'TESTPROMO'").get() as { n: number }).n;
const onNight = (date: string, set: string) =>
  db.prepare(`UPDATE room_inventory SET ${set} WHERE room_type_id = ? AND stay_date = ?`).run(ROOM, date);

describe('booking', () => {
  beforeEach(() => {
    ({ db, app } = setup());
    setInventory(db, day(0), day(40));
  });

  it.each([1, 10])('books %i room(s) for 30 nights without consuming the checkout day', async (rooms) => {
    const res = await book(app, { rooms });
    expect(res.status).toBe(201);
    expect(reserved(db, day(1), day(31))).toEqual(Array(30).fill(rooms));
    expect(reserved(db, day(31), day(32))).toEqual([0]);
  });

  it('accepts a booking checking in today (UTC)', async () => {
    expect((await book(app, { checkIn: day(0), checkOut: day(1) })).status).toBe(201);
  });

  it.each([
    ['rejects a 31-night booking with HTTP 400', { checkOut: day(32) }],
    ['rejects an 11-room booking with HTTP 400', { rooms: 11 }],
    ['rejects a 0-room booking with HTTP 400', { rooms: 0 }],
    ['rejects a 2.5-room booking with HTTP 400', { rooms: 2.5 }],
    ['rejects a -1-room booking with HTTP 400', { rooms: -1 }],
    ['rejects a booking checking in yesterday with HTTP 400', { checkIn: day(-1) }],
    ['rejects a zero-night booking with HTTP 400', { checkOut: day(1) }],
    ['rejects a negative-length booking with HTTP 400', { checkIn: day(2), checkOut: day(1) }],
    ['rejects an impossible checkIn with HTTP 400', { checkIn: '2026-13-01' }],
    ['rejects an impossible checkOut with HTTP 400', { checkOut: '2026-13-01' }],
    ['rejects a non-date checkIn with HTTP 400', { checkIn: 'not-a-date' }],
    ['rejects a non-date checkOut with HTTP 400', { checkOut: 'not-a-date' }],
  ])('%s', async (_name, fields) => {
    const before = count();
    expect((await book(app, fields)).status).toBe(400);
    expect(count()).toBe(before);
    expect(reserved(db, day(0), day(40))).toEqual(Array(40).fill(0));
  });

  it.each([
    ['children', { children: 5 }, 'CHILDREN_OCCUPANCY_EXCEEDED'],
    ['adults', { adults: 5 }, 'OCCUPANCY_EXCEEDED'],
  ])('rejects too many %s with HTTP 400', async (_name, fields, code) => {
    db.prepare('UPDATE room_types SET max_adults = 2, max_children = 2 WHERE id = ?').run(ROOM);
    const res = await book(app, { rooms: 2, ...fields });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(code);
    expect(reserved(db, day(1), day(31))).toEqual(Array(30).fill(0));
  });

  it.each([
    ['a stop-sell night', 'stop_sell = 1', 'STOP_SELL_ACTIVE', 1],
    ['only 9 of 10 rooms on one night', 'total_rooms = 9', 'INSUFFICIENT_INVENTORY', 10],
  ])('rejects %s with 409', async (_name, set, code, rooms) => {
    onNight(day(15), set);
    const res = await book(app, { rooms });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe(code);
    expect(reserved(db, day(1), day(31))).toEqual(Array(30).fill(0));
  });

  it('rolls back every night when a later night is taken after the availability check', async () => {
    // Fires on the first night's decrement, i.e. after the check and before night 16 is updated.
    db.exec(`
      CREATE TRIGGER competing_booking AFTER UPDATE OF reserved_rooms ON room_inventory
      WHEN NEW.stay_date = '${day(1)}'
      BEGIN
        UPDATE room_inventory SET reserved_rooms = total_rooms WHERE room_type_id = '${ROOM}' AND stay_date = '${day(16)}';
      END
    `);
    const before = count();
    const res = await book(app, { rooms: 10 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONCURRENCY_INVENTORY_CONFLICT');
    expect(count()).toBe(before);
    expect(reserved(db, day(1), day(31))).toEqual(Array(30).fill(0));
  });

  it('rejects a stay shorter than the minimum set through the Extranet with HTTP 400', async () => {
    await request(app)
      .patch('/api/v1/extranet/inventory')
      .send({ roomTypeId: ROOM, stayDate: day(1), minStayNights: 3 })
      .expect(200);
    const before = count();
    const res = await book(app, { checkOut: day(3) });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MIN_STAY_NOT_MET');
    expect(count()).toBe(before);
  });

  it('keeps the 30-night snapshot after names change', async () => {
    const { reservation } = (await book(app)).body;
    expect(reservation.nightlyBreakdown).toHaveLength(30);
    for (const field of ['propertyName', 'roomTypeName', 'ratePlanName', 'mealPlan', 'cancellationPolicySnapshot', 'freeCancellationUntil']) {
      expect(reservation[field]).toBeTruthy();
    }
    expect(reservation.isRefundable).toBe(true);
    db.exec("UPDATE properties SET name = 'x'; UPDATE room_types SET name = 'x'; UPDATE rate_plans SET name = 'x'");
    const lookup = await request(app)
      .get('/api/v1/reservations/lookup')
      .query({ confirmationCode: reservation.confirmationCode, pin: reservation.pinCode });
    expect(lookup.body.reservation).toEqual(reservation);
  });

  it('replays a 30-night, 10-room booking without reserving or using the promo again', async () => {
    addPromo(db);
    const fields = { rooms: 10, promoCode: 'TESTPROMO' };
    const first = await book(app, fields, 'booking-key-1');
    expect(first.status).toBe(201);
    for (let i = 0; i < 2; i += 1) {
      const replay = await book(app, fields, 'booking-key-1');
      expect(replay.status).toBe(200);
      expect(replay.body.idempotentReplay).toBe(true);
      expect(replay.body.reservation).toEqual(first.body.reservation);
    }
    expect(reserved(db, day(1), day(31))).toEqual(Array(30).fill(10));
    expect(usedCount()).toBe(1);
  });
});

describe('modification and UTC dates (fixed clock)', () => {
  const at = (iso: string) => vi.setSystemTime(new Date(iso));
  const originalTz = process.env.TZ;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at('2026-06-05T09:00:00Z');
    ({ db, app } = setup());
    setInventory(db, '2026-06-01', '2026-08-10');
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  async function create(checkIn = '2026-06-10', checkOut = '2026-06-17', fields: Record<string, unknown> = {}) {
    const res = await book(app, { checkIn, checkOut, ...fields });
    expect(res.status).toBe(201);
    return res.body.reservation;
  }
  type Booked = { confirmationCode: string; pinCode: string };
  const modify = (r: Booked, updates: Record<string, unknown>) =>
    request(app).patch(`/api/v1/reservations/${r.confirmationCode}`).send({ pinCode: r.pinCode, ...updates });
  const stored = (r: Booked) =>
    db.prepare('SELECT * FROM reservations WHERE confirmation_code = ?').get(r.confirmationCode);
  const inventory = () =>
    db.prepare('SELECT * FROM room_inventory WHERE room_type_id = ? ORDER BY stay_date').all(ROOM);

  it('extends 7 nights to 30, crediting back its own hold and returning the delta', async () => {
    db.prepare('UPDATE room_inventory SET total_rooms = 1').run();
    const r = await create();
    expect(r.totalCents).toBe(104286);
    const res = await modify(r, { checkOut: '2026-07-10' });
    expect(res.status).toBe(200);
    expect(res.body.priceDeltaCents).toBe(342654);
    expect(res.body.reservation).toMatchObject({
      roomSubtotalCents: 387000, cityFeeCents: 13500, taxesCents: 46440, totalCents: 446940,
    });
    expect(reserved(db, '2026-06-10', '2026-07-10')).toEqual(Array(30).fill(1));
  });

  it('shortens a fully sold hold and releases the dropped nights', async () => {
    db.prepare('UPDATE room_inventory SET total_rooms = 2').run();
    const r = await create('2026-06-28', '2026-07-12', { rooms: 2 });
    expect((await modify(r, { checkIn: '2026-07-01', checkOut: '2026-07-11' })).status).toBe(200);
    expect(reserved(db, '2026-06-28', '2026-07-12')).toEqual([0, 0, 0, ...Array(10).fill(2), 0]);
  });

  it('raises the room count from 1 to 3', async () => {
    const r = await create();
    expect((await modify(r, { rooms: 3 })).status).toBe(200);
    expect(reserved(db, '2026-06-10', '2026-06-17')).toEqual(Array(7).fill(3));
  });

  it.each([
    ['0 rooms', { rooms: 0 }],
    ['11 rooms', { rooms: 11 }],
    ['31 nights', { checkIn: '2026-06-20', checkOut: '2026-07-21' }],
    ['a past checkIn', { checkIn: '2026-06-04', checkOut: '2026-06-11' }],
  ])('rejects a change to %s with 400 and changes nothing', async (_name, updates) => {
    const r = await create();
    const before = { row: stored(r), inventory: inventory() };
    expect((await modify(r, updates)).status).toBe(400);
    expect({ row: stored(r), inventory: inventory() }).toEqual(before);
  });

  it('rejects a change to unavailable dates with 409 and changes nothing', async () => {
    const r = await create();
    db.prepare("UPDATE room_inventory SET total_rooms = 0 WHERE room_type_id = ? AND stay_date BETWEEN '2026-06-20' AND '2026-06-26'").run(ROOM);
    const before = { row: stored(r), inventory: inventory() };
    expect((await modify(r, { checkIn: '2026-06-20', checkOut: '2026-06-27' })).status).toBe(409);
    expect({ row: stored(r), inventory: inventory() }).toEqual(before);
  });

  it('rejects modifying a cancelled reservation with 409', async () => {
    const r = await create();
    await request(app).post(`/api/v1/reservations/${r.confirmationCode}/cancel`).send({ pinCode: r.pinCode }).expect(200);
    const before = { row: stored(r), inventory: inventory() };
    const res = await modify(r, { checkOut: '2026-06-20' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESERVATION_NOT_MODIFIABLE');
    expect({ row: stored(r), inventory: inventory() }).toEqual(before);
  });

  it('moves the free cancellation deadline with checkIn only', async () => {
    const r = await create();
    expect(r.freeCancellationUntil).toBe('2026-06-08T15:00:00.000Z');
    const moved = await modify(r, { checkIn: '2026-07-01', checkOut: '2026-07-31' });
    expect(moved.body.reservation.freeCancellationUntil).toBe('2026-06-29T15:00:00.000Z');
    const shortened = await modify(r, { checkOut: '2026-07-11' });
    expect(shortened.status).toBe(200);
    expect(shortened.body.reservation.freeCancellationUntil).toBe('2026-06-29T15:00:00.000Z');
  });

  it('refunds nothing when the recomputed deadline has already passed', async () => {
    const r = await create('2026-06-20', '2026-06-27');
    expect(r.freeCancellationUntil).toBe('2026-06-18T15:00:00.000Z');
    at('2026-06-10T09:00:00Z');
    const moved = await modify(r, { checkIn: '2026-06-11', checkOut: '2026-06-18' });
    expect(moved.body.reservation.freeCancellationUntil).toBe('2026-06-09T15:00:00.000Z');
    const cancelled = await request(app).post(`/api/v1/reservations/${r.confirmationCode}/cancel`).send({ pinCode: r.pinCode });
    expect(cancelled.body.refundCents).toBe(0);
  });

  it('keeps a non-refundable reservation without a deadline or refund', async () => {
    const r = await create('2026-06-10', '2026-06-17', { ratePlanId: 'room_azure_king_nrf' });
    const moved = await modify(r, { checkIn: '2026-07-01', checkOut: '2026-07-31' });
    expect(moved.body.reservation.freeCancellationUntil).toBeNull();
    at('2026-07-01T09:00:00Z');
    const cancelled = await request(app).post(`/api/v1/reservations/${r.confirmationCode}/cancel`).send({ pinCode: r.pinCode });
    expect(cancelled.body.refundCents).toBe(0);
  });

  it.each([
    ['Africa/Johannesburg', -120, '2026-03-01T23:00:00Z', '2026-03-01', 200, 201],
    ['America/Los_Angeles', 480, '2026-03-02T02:00:00Z', '2026-03-01', 400, 400],
    ['America/Los_Angeles', 480, '2026-03-02T02:00:00Z', '2026-03-02', 200, 201],
  ])('uses the UTC date under TZ=%s at %#', async (tz, offset, now, checkIn, quoteStatus, bookStatus) => {
    process.env.TZ = tz;
    at(now);
    expect(new Date().getTimezoneOffset()).toBe(offset);
    setInventory(db, '2026-03-01', '2026-03-05');
    const stay = { checkIn, checkOut: '2026-03-03' };
    expect((await quote(app, stay)).status).toBe(quoteStatus);
    expect((await book(app, stay)).status).toBe(bookStatus);
    if (bookStatus === 400) expect(reserved(db, '2026-03-01', '2026-03-03')).toEqual([0, 0]);
  });
});
