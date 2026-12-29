import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDatabase, type AppDatabase } from '../src/db/database.js';
import { addDays, enumerateStayDates, todayUtcIso } from '../src/utils/dates.js';

export const ROOM = 'room_azure_king';
export const PLAN = 'room_azure_king_flex';

/** Seeded app whose room type is large enough for 10-room, 3-adults-per-room requests. */
export function setup() {
  const db = createDatabase(':memory:', { seed: true });
  const app = createApp(db, { enableStatic: false, enableRateLimit: false });
  return { db, app };
}

export const day = (offset: number) => addDays(todayUtcIso(), offset);

/** Gives every night in [from, to) the same inventory and a 12900-cent rate. */
export function setInventory(db: AppDatabase, from: string, to: string, totalRooms = 10) {
  const stmt = db.prepare(`
    INSERT INTO room_inventory (room_type_id, stay_date, total_rooms, reserved_rooms, blocked_rooms, price_cents, stop_sell, min_stay_nights)
    VALUES (?, ?, ?, 0, 0, 12900, 0, 1)
    ON CONFLICT (room_type_id, stay_date) DO UPDATE SET
      total_rooms = excluded.total_rooms, reserved_rooms = 0, blocked_rooms = 0,
      price_cents = 12900, stop_sell = 0, min_stay_nights = 1
  `);
  for (const date of enumerateStayDates(from, to)) stmt.run(ROOM, date, totalRooms);
}

export function reserved(db: AppDatabase, from: string, to: string): number[] {
  const stmt = db.prepare('SELECT reserved_rooms FROM room_inventory WHERE room_type_id = ? AND stay_date = ?');
  return enumerateStayDates(from, to).map(
    (date) => (stmt.get(ROOM, date) as { reserved_rooms: number } | undefined)?.reserved_rooms ?? 0
  );
}

export function quote(app: ReturnType<typeof createApp>, overrides: Record<string, unknown> = {}) {
  return request(app)
    .post('/api/v1/quotes')
    .send({ roomTypeId: ROOM, ratePlanId: PLAN, checkIn: day(1), checkOut: day(31), rooms: 1, ...overrides });
}

export function book(app: ReturnType<typeof createApp>, overrides: Record<string, unknown> = {}, key?: string) {
  const req = request(app).post('/api/v1/reservations');
  if (key) req.set('Idempotency-Key', key);
  return req.send({
    roomTypeId: ROOM,
    ratePlanId: PLAN,
    checkIn: day(1),
    checkOut: day(31),
    rooms: 1,
    adults: 1,
    children: 0,
    guestFullName: 'Test Guest',
    guestEmail: 'guest@example.com',
    guestPhone: '+1 555 000 0000',
    paymentMethod: 'demo_card_hold',
    ...overrides,
  });
}

export function addPromo(db: AppDatabase, fields: Record<string, string | number> = {}) {
  const promo = {
    code: 'TESTPROMO',
    description: 'test',
    discount_percent: 50,
    max_discount_cents: 10000,
    min_nights: 5,
    min_subtotal_cents: 0,
    valid_from: day(-1),
    valid_until: day(400),
    max_uses: 5,
    used_count: 0,
    is_active: 1,
    ...fields,
  };
  const cols = Object.keys(promo);
  db.prepare(`INSERT INTO promo_codes (${cols.join(',')}) VALUES (${cols.map((c) => '@' + c).join(',')})`).run(promo);
}
