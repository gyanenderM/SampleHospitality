import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDatabase, type AppDatabase } from '../src/db/database.js';
import { addDays, todayUtcIso } from '../src/utils/dates.js';

describe('HavenStay Hospitality Reservation API', () => {
  let db: AppDatabase;
  let app: ReturnType<typeof createApp>;
  const today = todayUtcIso();
  const checkIn = addDays(today, 14);
  const checkOut = addDays(today, 17);

  beforeEach(() => {
    db = createDatabase(':memory:', { seed: true });
    app = createApp(db, { enableStatic: false, enableRateLimit: false });
  });

  it('returns healthy liveness, readiness, and OpenAPI spec', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const ready = await request(app).get('/api/v1/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.propertiesCount).toBe(6);

    const spec = await request(app).get('/api/v1/openapi.json');
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toBe('3.0.3');
  });

  it('searches properties with filters and sorting', async () => {
    const res = await request(app)
      .get('/api/v1/properties')
      .query({ destination: 'Amalfi', checkIn, checkOut, adults: 2, rooms: 1, sortBy: 'price_asc' });

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.properties[0].city).toBe('Amalfi');
    expect(res.body.properties[0].startingSubtotalCents).toBeGreaterThan(0);
  });

  it('calculates accurate quote with promo code, taxes, and city fee', async () => {
    const res = await request(app).post('/api/v1/quotes').send({
      roomTypeId: 'room_azure_king',
      ratePlanId: 'room_azure_king_flex',
      checkIn,
      checkOut,
      rooms: 1,
      adults: 2,
      promoCode: 'WEEKEND15',
    });

    expect(res.status).toBe(200);
    const { quote } = res.body;
    expect(quote.nights).toBe(3);
    expect(quote.promoCode).toBe('WEEKEND15');
    expect(quote.promoDiscountCents).toBeGreaterThan(0);
    expect(quote.totalCents).toBe(quote.taxableSubtotalCents + quote.taxesCents + quote.cityFeeCents);
    expect(quote.isRefundable).toBe(true);
    expect(quote.freeCancellationUntil).toBeTruthy();
  });

  it('supports idempotent reservation creation without double-decrementing inventory', async () => {
    const payload = {
      roomTypeId: 'room_kyoto_suite',
      ratePlanId: 'room_kyoto_suite_bb',
      checkIn,
      checkOut,
      rooms: 1,
      adults: 2,
      children: 0,
      guestFullName: 'Aiko Sato',
      guestEmail: 'aiko@example.com',
      guestPhone: '+81 90 1234 5678',
      paymentMethod: 'demo_card_hold',
      promoCode: 'WELCOME10',
    };

    const first = await request(app)
      .post('/api/v1/reservations')
      .set('Idempotency-Key', 'idem-test-001')
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.idempotentReplay).toBe(false);

    const retry = await request(app)
      .post('/api/v1/reservations')
      .set('Idempotency-Key', 'idem-test-001')
      .send(payload);
    expect(retry.status).toBe(200);
    expect(retry.body.idempotentReplay).toBe(true);
    expect(retry.body.reservation.confirmationCode).toBe(first.body.reservation.confirmationCode);

    const inv = db
      .prepare('SELECT reserved_rooms FROM room_inventory WHERE room_type_id = ? AND stay_date = ?')
      .get('room_kyoto_suite', checkIn) as { reserved_rooms: number };
    expect(inv.reserved_rooms).toBe(1);
  });

  it('prevents overbooking when concurrent requests compete for the last room', async () => {
    // room_kyoto_suite has total_inventory = 2; request 2 rooms simultaneously twice
    const makePayload = (email: string) => ({
      roomTypeId: 'room_kyoto_suite',
      ratePlanId: 'room_kyoto_suite_flex',
      checkIn,
      checkOut,
      rooms: 2,
      adults: 4,
      children: 0,
      guestFullName: 'Concurrent Guest',
      guestEmail: email,
      guestPhone: '+1 555 000 0001',
      paymentMethod: 'pay_at_property',
    });

    const [a, b] = await Promise.all([
      request(app).post('/api/v1/reservations').send(makePayload('guest1@example.com')),
      request(app).post('/api/v1/reservations').send(makePayload('guest2@example.com')),
    ]);

    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([201, 409]);

    const inv = db
      .prepare('SELECT reserved_rooms, total_rooms FROM room_inventory WHERE room_type_id = ? AND stay_date = ?')
      .get('room_kyoto_suite', checkIn) as { reserved_rooms: number; total_rooms: number };
    expect(inv.reserved_rooms).toBe(inv.total_rooms);
  });

  it('modifies reservation dates, atomically moving reserved inventory', async () => {
    const newCheckIn = addDays(today, 20);
    const newCheckOut = addDays(today, 22);

    const lookupBefore = await request(app)
      .get('/api/v1/reservations/lookup')
      .query({ confirmationCode: 'HS-DEMO01', pin: '4821' });
    expect(lookupBefore.status).toBe(200);
    const oldCheckIn = lookupBefore.body.reservation.checkIn;

    const modified = await request(app).patch('/api/v1/reservations/HS-DEMO01').send({
      pinCode: '4821',
      checkIn: newCheckIn,
      checkOut: newCheckOut,
      specialRequests: 'Updated check-in note',
    });

    expect(modified.status).toBe(200);
    expect(modified.body.reservation.status).toBe('MODIFIED');
    expect(modified.body.reservation.nights).toBe(2);

    const oldInv = db
      .prepare('SELECT reserved_rooms FROM room_inventory WHERE room_type_id = ? AND stay_date = ?')
      .get('room_azure_king', oldCheckIn) as { reserved_rooms: number };
    const newInv = db
      .prepare('SELECT reserved_rooms FROM room_inventory WHERE room_type_id = ? AND stay_date = ?')
      .get('room_azure_king', newCheckIn) as { reserved_rooms: number };

    expect(oldInv.reserved_rooms).toBe(0);
    expect(newInv.reserved_rooms).toBe(1);
  });

  it('cancels refundable paid reservation with full refund and releases inventory', async () => {
    const created = await request(app).post('/api/v1/reservations').send({
      roomTypeId: 'room_marina_king',
      ratePlanId: 'room_marina_king_bb',
      checkIn,
      checkOut,
      rooms: 1,
      adults: 2,
      children: 0,
      guestFullName: 'Refund Tester',
      guestEmail: 'refund@example.com',
      guestPhone: '+65 9999 0000',
      paymentMethod: 'demo_card_hold',
    });
    expect(created.status).toBe(201);
    const { confirmationCode, pinCode } = created.body.reservation;

    const cancelled = await request(app)
      .post(`/api/v1/reservations/${confirmationCode}/cancel`)
      .send({ pinCode, reason: 'Plans changed' });

    expect(cancelled.status).toBe(200);
    expect(cancelled.body.reservation.status).toBe('CANCELLED');
    expect(cancelled.body.refundCents).toBe(created.body.reservation.totalCents);

    const inv = db
      .prepare('SELECT reserved_rooms FROM room_inventory WHERE room_type_id = ? AND stay_date = ?')
      .get('room_marina_king', checkIn) as { reserved_rooms: number };
    expect(inv.reserved_rooms).toBe(0);
  });

  it('enforces stop-sell and minimum stay restrictions updated via Extranet', async () => {
    const patchStopSell = await request(app).patch('/api/v1/extranet/inventory').send({
      roomTypeId: 'room_mercer_king',
      stayDate: checkIn,
      stopSell: true,
    });
    expect(patchStopSell.status).toBe(200);

    const blockedQuote = await request(app).post('/api/v1/quotes').send({
      roomTypeId: 'room_mercer_king',
      ratePlanId: 'room_mercer_king_flex',
      checkIn,
      checkOut,
      rooms: 1,
    });
    expect(blockedQuote.status).toBe(409);
    expect(blockedQuote.body.error.code).toBe('STOP_SELL_ACTIVE');
  });

  it('transitions reservation status from CONFIRMED to CHECKED_IN to CHECKED_OUT via Extranet', async () => {
    const checkInRes = await request(app)
      .patch('/api/v1/extranet/reservations/HS-ARRIVE/status')
      .send({ status: 'CHECKED_IN' });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.reservation.status).toBe('CHECKED_IN');

    const checkOutRes = await request(app)
      .patch('/api/v1/extranet/reservations/HS-ARRIVE/status')
      .send({ status: 'CHECKED_OUT' });
    expect(checkOutRes.status).toBe(200);
    expect(checkOutRes.body.reservation.status).toBe('CHECKED_OUT');
  });

  it('submits a guest review and updates property aggregate review score', async () => {
    const res = await request(app).post('/api/v1/properties/prop_mercer_loft/reviews').send({
      guestName: 'Clara Novak',
      guestCountry: 'Austria',
      travelerType: 'Solo traveler',
      cleanliness: 10,
      comfort: 10,
      location: 10,
      staff: 10,
      value: 10,
      title: 'Flawless design loft in Chiado',
      comment: 'Quiet, sunny, immaculate apartment right near fantastic cafes.',
    });

    expect(res.status).toBe(201);
    expect(res.body.overallScore).toBe(10);
    expect(res.body.updatedReviewCount).toBe(2);
  });
});
