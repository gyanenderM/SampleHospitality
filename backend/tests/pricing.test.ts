import { beforeEach, describe, expect, it } from 'vitest';
import type { AppDatabase } from '../src/db/database.js';
import { addPromo, day, quote, setInventory, setup } from './helpers.js';

describe('pricing: stay length, room count and date rules', () => {
  let db: AppDatabase;
  let app: ReturnType<typeof setup>['app'];

  beforeEach(() => {
    ({ db, app } = setup());
    setInventory(db, day(0), day(40));
  });

  it.each([
    ['accepts a 7-night stay', 7],
    ['accepts an 8-night stay', 8],
    ['accepts a 30-night stay', 30],
  ])('%s', async (_name, nights) => {
    const res = await quote(app, { checkOut: day(1 + nights) });
    expect(res.status).toBe(200);
    expect(res.body.quote.nights).toBe(nights);
    expect(res.body.quote.nightlyRates).toHaveLength(nights);
  });

  it('rejects a 31-night stay with HTTP 400', async () => {
    const res = await quote(app, { checkOut: day(32) });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MAX_STAY_EXCEEDED');
    expect(res.body.quote).toBeUndefined();
  });

  it('accepts 1 room', async () => {
    expect((await quote(app, { rooms: 1 })).status).toBe(200);
  });

  it('accepts 10 rooms', async () => {
    expect((await quote(app, { rooms: 10 })).status).toBe(200);
  });

  it('rejects 11 rooms with HTTP 400', async () => {
    expect((await quote(app, { rooms: 11 })).status).toBe(400);
  });

  it.each([0, 2.5, -1])('rejects %s rooms with HTTP 400', async (rooms) => {
    expect((await quote(app, { rooms })).status).toBe(400);
  });

  it('accepts checkIn equal to today (UTC)', async () => {
    expect((await quote(app, { checkIn: day(0), checkOut: day(1) })).status).toBe(200);
  });

  it('rejects checkIn 1 day before today (UTC) with HTTP 400', async () => {
    const res = await quote(app, { checkIn: day(-1), checkOut: day(1) });
    expect(res.status).toBe(400);
    expect(res.body.quote).toBeUndefined();
  });

  it.each([
    ['checkOut equal to checkIn', { checkIn: day(2), checkOut: day(2) }],
    ['checkOut before checkIn', { checkIn: day(2), checkOut: day(1) }],
    ['an impossible checkIn date', { checkIn: '2026-13-01' }],
    ['an impossible checkOut date', { checkOut: '2026-13-01' }],
    ['a non-date checkIn', { checkIn: 'not-a-date' }],
    ['a non-date checkOut', { checkOut: 'not-a-date' }],
  ])('rejects %s with HTTP 400', async (_name, dates) => {
    expect((await quote(app, dates)).status).toBe(400);
  });

  it.each([
    [12900, 387000, 46440, 446940],
    [12999, 389970, 46796, 450266],
  ])('prices 30 nights at %i cents in integer cents', async (rate, subtotal, tax, total) => {
    // 12900-cent inventory price; the rate plan's fixed add-on supplies the rest of the nightly rate.
    db.prepare("UPDATE rate_plans SET price_multiplier = 1, fixed_addon_cents = ? WHERE id = 'room_azure_king_flex'").run(
      rate - 12900
    );
    const { quote: q } = (await quote(app)).body;
    expect(q.nightlyRates.map((n: { ratePlanNightlyCents: number }) => n.ratePlanNightlyCents)).toEqual(Array(30).fill(rate));
    expect(q).toMatchObject({ roomSubtotalCents: subtotal, cityFeeCents: 13500, taxesCents: tax, totalCents: total });
  });

  it('applies a promo discount to a 10-night stay', async () => {
    addPromo(db);
    const stay = { checkOut: day(11) };
    const without = await quote(app, stay);
    expect(without.body.quote).toMatchObject({ roomSubtotalCents: 129000, cityFeeCents: 4500, taxesCents: 15480, totalCents: 148980 });
    const withPromo = await quote(app, { ...stay, promoCode: 'TESTPROMO' });
    expect(withPromo.status).toBe(200);
    // roomSubtotalCents stays gross; the discounted room subtotal is taxableSubtotalCents
    expect(withPromo.body.quote).toMatchObject({ taxableSubtotalCents: 119000, cityFeeCents: 4500, taxesCents: 14280, totalCents: 137780 });
  });

  it.each([
    ['PROMO_MIN_NIGHTS_NOT_MET', {}, 4],
    ['PROMO_NOT_FOUND', null, 30],
    ['PROMO_INACTIVE', { is_active: 0 }, 30],
    ['PROMO_OUTSIDE_VALIDITY', { valid_until: day(-1) }, 30],
    ['PROMO_OUTSIDE_VALIDITY', { valid_from: day(1) }, 30],
    ['PROMO_MAX_USES_REACHED', { used_count: 5 }, 30],
  ])('rejects a promo with %s', async (code, fields, nights) => {
    if (fields) addPromo(db, fields);
    const res = await quote(app, { checkOut: day(1 + nights), promoCode: 'TESTPROMO' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(code);
    expect(res.body.quote).toBeUndefined();
  });

  it.each([
    ['ROOM_TYPE_NOT_FOUND', { roomTypeId: 'nope' }],
    ['RATE_PLAN_NOT_FOUND', { ratePlanId: 'nope' }],
  ])('returns 404 %s', async (code, fields) => {
    const res = await quote(app, fields);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe(code);
    expect(res.body.quote).toBeUndefined();
  });

  it('returns 404 PROPERTY_NOT_FOUND', async () => {
    // A quote names no property; it is reached only through the room type's property.
    db.pragma('foreign_keys = OFF');
    db.prepare("UPDATE room_types SET property_id = 'nope' WHERE id = 'room_azure_king'").run();
    const res = await quote(app);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PROPERTY_NOT_FOUND');
  });
});
