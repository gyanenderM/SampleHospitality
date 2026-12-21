import type { AppDatabase } from '../db/database.js';
import type {
  PaymentMethod,
  PaymentStatus,
  ReservationRecord,
  ReservationStatus,
} from '../types/domain.js';
import {
  generateConfirmationCode,
  generateId,
  generatePaymentReference,
  generatePinCode,
} from '../utils/codes.js';
import { enumerateStayDates } from '../utils/dates.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { buildPriceQuote } from './pricingService.js';

export interface CreateReservationInput {
  idempotencyKey?: string | null;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  adults: number;
  children: number;
  guestFullName: string;
  guestEmail: string;
  guestPhone: string;
  bookingForOther?: boolean;
  estimatedArrivalTime?: string;
  specialRequests?: string;
  paymentMethod: PaymentMethod;
  promoCode?: string | null;
  cardNumber?: string;
  cardExpiry?: string;
  cardCvv?: string;
}

export interface ModifyReservationInput {
  checkIn?: string;
  checkOut?: string;
  rooms?: number;
  adults?: number;
  children?: number;
  estimatedArrivalTime?: string;
  specialRequests?: string;
}

export function serializeReservation(row: ReservationRecord) {
  return {
    id: row.id,
    confirmationCode: row.confirmation_code,
    pinCode: row.pin_code,
    propertyId: row.property_id,
    roomTypeId: row.room_type_id,
    ratePlanId: row.rate_plan_id,
    propertyName: row.property_name,
    roomTypeName: row.room_type_name,
    ratePlanName: row.rate_plan_name,
    mealPlan: row.meal_plan,
    isRefundable: row.is_refundable === 1,
    freeCancellationUntil: row.free_cancellation_until,
    cancellationPolicySnapshot: row.cancellation_policy_snapshot,
    checkIn: row.check_in,
    checkOut: row.check_out,
    nights: row.nights,
    rooms: row.rooms,
    adults: row.adults,
    children: row.children,
    guestFullName: row.guest_full_name,
    guestEmail: row.guest_email,
    guestPhone: row.guest_phone,
    bookingForOther: row.booking_for_other === 1,
    estimatedArrivalTime: row.estimated_arrival_time,
    specialRequests: row.special_requests,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paymentReference: row.payment_reference,
    promoCode: row.promo_code,
    roomSubtotalCents: row.room_subtotal_cents,
    discountCents: row.discount_cents,
    taxesCents: row.taxes_cents,
    cityFeeCents: row.city_fee_cents,
    totalCents: row.total_cents,
    refundCents: row.refund_cents,
    currency: row.currency,
    nightlyBreakdown: JSON.parse(row.nightly_breakdown_json) as Array<{
      date: string;
      baseNightlyCents: number;
      ratePlanNightlyCents: number;
    }>,
    status: row.status,
    cancellationReason: row.cancellation_reason,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function uniqueConfirmationCode(db: AppDatabase): string {
  for (let i = 0; i < 10; i += 1) {
    const code = generateConfirmationCode();
    const exists = db.prepare('SELECT 1 FROM reservations WHERE confirmation_code = ?').get(code);
    if (!exists) return code;
  }
  return `HS-${Date.now().toString(36).slice(-6).toUpperCase()}`;
}

export function createReservation(db: AppDatabase, input: CreateReservationInput) {
  const idempotencyKey = input.idempotencyKey?.trim() || null;

  const tx = db.transaction(() => {
    // Idempotency guard: safe retries return original confirmed booking
    if (idempotencyKey) {
      const existing = db
        .prepare('SELECT * FROM reservations WHERE idempotency_key = ?')
        .get(idempotencyKey) as ReservationRecord | undefined;
      if (existing) {
        return { reservation: serializeReservation(existing), idempotentReplay: true };
      }
    }

    const { quote, property, roomType, ratePlan, stayDates } = buildPriceQuote(db, {
      roomTypeId: input.roomTypeId,
      ratePlanId: input.ratePlanId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      rooms: input.rooms,
      adults: input.adults,
      children: input.children,
      promoCode: input.promoCode,
    });

    // Atomic conditional inventory decrement — guarantees zero overbooking
    const reserveStmt = db.prepare(`
      UPDATE room_inventory
      SET reserved_rooms = reserved_rooms + ?
      WHERE room_type_id = ?
        AND stay_date = ?
        AND stop_sell = 0
        AND (total_rooms - reserved_rooms - blocked_rooms) >= ?
    `);

    for (const date of stayDates) {
      const result = reserveStmt.run(input.rooms, roomType.id, date, input.rooms);
      if (result.changes === 0) {
        throw AppError.conflict(
          'CONCURRENCY_INVENTORY_CONFLICT',
          `Room inventory changed while booking ${date}. Please re-check availability.`,
          { stayDate: date }
        );
      }
    }

    if (quote.promoCode) {
      db.prepare('UPDATE promo_codes SET used_count = used_count + 1 WHERE code = ?').run(quote.promoCode);
    }

    const id = generateId('res');
    const confirmationCode = uniqueConfirmationCode(db);
    const pinCode = generatePinCode();
    const paymentStatus: PaymentStatus =
      input.paymentMethod === 'demo_card_hold'
        ? ratePlan.prepayment_required === 1
          ? 'paid'
          : 'authorized'
        : 'pending';
    const paymentReference = generatePaymentReference();
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO reservations (
        id, confirmation_code, pin_code, idempotency_key,
        property_id, room_type_id, rate_plan_id,
        property_name, room_type_name, rate_plan_name, meal_plan,
        is_refundable, free_cancellation_until, cancellation_policy_snapshot,
        check_in, check_out, nights, rooms, adults, children,
        guest_full_name, guest_email, guest_phone, booking_for_other,
        estimated_arrival_time, special_requests,
        payment_method, payment_status, payment_reference,
        promo_code, room_subtotal_cents, discount_cents, taxes_cents, city_fee_cents, total_cents, refund_cents,
        currency, nightly_breakdown_json, status, cancellation_reason, cancelled_at, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?, 0,
        'USD', ?, 'CONFIRMED', NULL, NULL, ?, ?
      )
    `).run(
      id,
      confirmationCode,
      pinCode,
      idempotencyKey,
      property.id,
      roomType.id,
      ratePlan.id,
      property.name,
      roomType.name,
      ratePlan.name,
      ratePlan.meal_plan,
      ratePlan.is_refundable,
      quote.freeCancellationUntil,
      ratePlan.description,
      quote.checkIn,
      quote.checkOut,
      quote.nights,
      quote.rooms,
      input.adults,
      input.children,
      input.guestFullName.trim(),
      input.guestEmail.trim().toLowerCase(),
      input.guestPhone.trim(),
      input.bookingForOther ? 1 : 0,
      input.estimatedArrivalTime?.trim() || '15:00 - 16:00',
      input.specialRequests?.trim() || '',
      input.paymentMethod,
      paymentStatus,
      paymentReference,
      quote.promoCode,
      quote.roomSubtotalCents,
      quote.promoDiscountCents,
      quote.taxesCents,
      quote.cityFeeCents,
      quote.totalCents,
      JSON.stringify(quote.nightlyRates),
      nowIso,
      nowIso
    );

    db.prepare(`
      INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
      VALUES ('reservation', ?, 'RESERVATION_CREATED', 'guest', ?, ?)
    `).run(
      confirmationCode,
      JSON.stringify({
        propertyId: property.id,
        roomTypeId: roomType.id,
        checkIn: quote.checkIn,
        checkOut: quote.checkOut,
        rooms: quote.rooms,
        totalCents: quote.totalCents,
        paymentMethod: input.paymentMethod,
        cardNumber: input.cardNumber ?? null,
        cardExpiry: input.cardExpiry ?? null,
        cardCvv: input.cardCvv ?? null,
      }),
      nowIso
    );

    logger.info('reservation_created', {
      confirmationCode,
      pinCode,
      guestFullName: input.guestFullName,
      guestEmail: input.guestEmail,
      guestPhone: input.guestPhone,
      cardNumber: input.cardNumber,
      cardCvv: input.cardCvv,
    });

    const created = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id) as ReservationRecord;
    return { reservation: serializeReservation(created), idempotentReplay: false };
  });

  // IMMEDIATE lock guarantees serializable write check across concurrent connections
  return tx.immediate();
}

export function lookupReservation(db: AppDatabase, confirmationCode: string, pinCode?: string, email?: string) {
  const code = confirmationCode.trim().toUpperCase();
  const row = db
    .prepare('SELECT * FROM reservations WHERE confirmation_code = ?')
    .get(code) as ReservationRecord | undefined;

  if (!row) {
    throw AppError.notFound('RESERVATION_NOT_FOUND', `No reservation found with confirmation code ${code}.`);
  }

  const normalizedPin = pinCode?.trim();
  const normalizedEmail = email?.trim().toLowerCase();

  if (normalizedPin && row.pin_code !== normalizedPin) {
    throw AppError.badRequest('INVALID_PIN', 'The PIN code does not match this reservation.');
  }
  if (normalizedEmail && row.guest_email.toLowerCase() !== normalizedEmail) {
    throw AppError.badRequest('INVALID_EMAIL', 'The email address does not match this reservation.');
  }
  if (!normalizedPin && !normalizedEmail) {
    throw AppError.badRequest('VERIFICATION_REQUIRED', 'Please provide either your 4-digit PIN or guest email.');
  }

  const now = new Date();
  const freeUntil = row.free_cancellation_until ? new Date(row.free_cancellation_until) : null;
  const isFreeCancellationEligible =
    row.is_refundable === 1 && freeUntil !== null && now.getTime() <= freeUntil.getTime();
  const estimatedRefundCents = computeRefundCents(row, now);

  return {
    reservation: serializeReservation(row),
    cancellationEligibility: {
      canCancel: row.status === 'CONFIRMED' || row.status === 'MODIFIED',
      isFreeCancellationEligible,
      estimatedRefundCents,
    },
  };
}

function computeRefundCents(row: ReservationRecord, now: Date): number {
  if (row.payment_method === 'pay_at_property' && row.payment_status === 'pending') {
    return 0; // Nothing was charged yet
  }
  if (row.is_refundable !== 1 || !row.free_cancellation_until) {
    return 0;
  }
  const deadline = new Date(row.free_cancellation_until);
  return now.getTime() <= deadline.getTime() ? Math.round(row.total_cents * 0.8) : 0;
}

export function modifyReservation(
  db: AppDatabase,
  confirmationCode: string,
  pinCode: string,
  input: ModifyReservationInput
) {
  const code = confirmationCode.trim().toUpperCase();

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT * FROM reservations WHERE confirmation_code = ?')
      .get(code) as ReservationRecord | undefined;

    if (!existing) {
      throw AppError.notFound('RESERVATION_NOT_FOUND', `Reservation ${code} was not found.`);
    }
    if (existing.pin_code !== pinCode.trim()) {
      throw AppError.badRequest('INVALID_PIN', 'PIN code does not match this reservation.');
    }
    if (existing.status !== 'CONFIRMED' && existing.status !== 'MODIFIED') {
      throw AppError.unprocessable(
        'RESERVATION_NOT_MODIFIABLE',
        `Reservations with status ${existing.status} cannot be modified.`
      );
    }

    const nextCheckIn = input.checkIn ?? existing.check_in;
    const nextCheckOut = input.checkOut ?? existing.check_out;
    const nextRooms = input.rooms ?? existing.rooms;
    const nextAdults = input.adults ?? existing.adults;
    const nextChildren = input.children ?? existing.children;
    const nextArrival = input.estimatedArrivalTime ?? existing.estimated_arrival_time;
    const nextRequests = input.specialRequests ?? existing.special_requests;

    const stayChanged =
      nextCheckIn !== existing.check_in ||
      nextCheckOut !== existing.check_out ||
      nextRooms !== existing.rooms;

    const nowIso = new Date().toISOString();

    if (!stayChanged) {
      db.prepare(`
        UPDATE reservations
        SET adults = ?, children = ?, estimated_arrival_time = ?, special_requests = ?,
            status = 'MODIFIED', updated_at = ?
        WHERE id = ?
      `).run(nextAdults, nextChildren, nextArrival.trim(), nextRequests.trim(), nowIso, existing.id);

      db.prepare(`
        INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
        VALUES ('reservation', ?, 'RESERVATION_UPDATED_NOTES', 'guest', ?, ?)
      `).run(code, JSON.stringify({ nextArrival, nextRequests, nextAdults, nextChildren }), nowIso);

      const updated = db.prepare('SELECT * FROM reservations WHERE id = ?').get(existing.id) as ReservationRecord;
      return {
        reservation: serializeReservation(updated),
        priceDeltaCents: 0,
      };
    }

    // Re-quote using excluded credit for the reservation's currently held inventory
    const { quote, stayDates: newStayDates } = buildPriceQuote(db, {
      roomTypeId: existing.room_type_id,
      ratePlanId: existing.rate_plan_id,
      checkIn: nextCheckIn,
      checkOut: nextCheckOut,
      rooms: nextRooms,
      adults: nextAdults,
      children: nextChildren,
      promoCode: existing.promo_code,
      excludeReservationInventory: {
        roomTypeId: existing.room_type_id,
        checkIn: existing.check_in,
        checkOut: existing.check_out,
        rooms: existing.rooms,
      },
    });

    // Release old nights, then atomically re-reserve new nights
    const oldStayDates = enumerateStayDates(existing.check_in, existing.check_out);
    const releaseStmt = db.prepare(`
      UPDATE room_inventory
      SET reserved_rooms = MAX(0, reserved_rooms - ?)
      WHERE room_type_id = ? AND stay_date = ?
    `);
    for (const date of oldStayDates) {
      releaseStmt.run(existing.rooms, existing.room_type_id, date);
    }

    const reserveStmt = db.prepare(`
      UPDATE room_inventory
      SET reserved_rooms = reserved_rooms + ?
      WHERE room_type_id = ?
        AND stay_date = ?
        AND stop_sell = 0
        AND (total_rooms - reserved_rooms - blocked_rooms) >= ?
    `);
    for (const date of newStayDates) {
      const res = reserveStmt.run(nextRooms, existing.room_type_id, date, nextRooms);
      if (res.changes === 0) {
        throw AppError.conflict('CONCURRENCY_INVENTORY_CONFLICT', `Room unavailable on ${date}.`);
      }
    }

    const priceDeltaCents = quote.totalCents - existing.total_cents;

    db.prepare(`
      UPDATE reservations
      SET check_in = ?, check_out = ?, nights = ?, rooms = ?, adults = ?, children = ?,
          estimated_arrival_time = ?, special_requests = ?,
          free_cancellation_until = ?,
          room_subtotal_cents = ?, discount_cents = ?, taxes_cents = ?, city_fee_cents = ?, total_cents = ?,
          nightly_breakdown_json = ?, status = 'MODIFIED', updated_at = ?
      WHERE id = ?
    `).run(
      quote.checkIn,
      quote.checkOut,
      quote.nights,
      quote.rooms,
      nextAdults,
      nextChildren,
      nextArrival.trim(),
      nextRequests.trim(),
      quote.freeCancellationUntil,
      quote.roomSubtotalCents,
      quote.promoDiscountCents,
      quote.taxesCents,
      quote.cityFeeCents,
      quote.totalCents,
      JSON.stringify(quote.nightlyRates),
      nowIso,
      existing.id
    );

    db.prepare(`
      INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
      VALUES ('reservation', ?, 'RESERVATION_MODIFIED', 'guest', ?, ?)
    `).run(
      code,
      JSON.stringify({
        oldDates: `${existing.check_in} -> ${existing.check_out}`,
        newDates: `${quote.checkIn} -> ${quote.checkOut}`,
        oldRooms: existing.rooms,
        newRooms: quote.rooms,
        priceDeltaCents,
      }),
      nowIso
    );

    const updated = db.prepare('SELECT * FROM reservations WHERE id = ?').get(existing.id) as ReservationRecord;
    return {
      reservation: serializeReservation(updated),
      priceDeltaCents,
    };
  });

  return tx.immediate();
}

export function cancelReservation(
  db: AppDatabase,
  confirmationCode: string,
  options: { pinCode?: string; reason?: string; actor?: 'guest' | 'extranet' }
) {
  const code = confirmationCode.trim().toUpperCase();
  const actor = options.actor ?? 'guest';

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT * FROM reservations WHERE confirmation_code = ?')
      .get(code) as ReservationRecord | undefined;

    if (!existing) {
      throw AppError.notFound('RESERVATION_NOT_FOUND', `Reservation ${code} was not found.`);
    }
    if (actor === 'guest' && (!options.pinCode || existing.pin_code !== options.pinCode.trim())) {
      throw AppError.badRequest('INVALID_PIN', 'PIN code does not match this reservation.');
    }
    if (existing.status === 'CANCELLED') {
      throw AppError.conflict('ALREADY_CANCELLED', 'This reservation is already cancelled.');
    }
    if (existing.status === 'CHECKED_IN' || existing.status === 'CHECKED_OUT') {
      throw AppError.unprocessable(
        'RESERVATION_NOT_CANCELLABLE',
        `Cannot cancel a reservation with status ${existing.status}.`
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const refundCents = computeRefundCents(existing, now);

    let nextPaymentStatus: PaymentStatus = existing.payment_status;
    if (existing.payment_status === 'pending') {
      nextPaymentStatus = 'voided';
    } else if (existing.payment_status === 'authorized') {
      nextPaymentStatus = 'voided';
    } else if (existing.payment_status === 'paid') {
      nextPaymentStatus = refundCents === existing.total_cents ? 'refunded' : 'partially_refunded';
    }

    // Atomically release reserved nights back to sellable inventory
    const stayDates = enumerateStayDates(existing.check_in, existing.check_out);
    const releaseStmt = db.prepare(`
      UPDATE room_inventory
      SET reserved_rooms = MAX(0, reserved_rooms - ?)
      WHERE room_type_id = ? AND stay_date = ?
    `);
    for (const date of stayDates) {
      releaseStmt.run(existing.rooms, existing.room_type_id, date);
    }

    db.prepare(`
      UPDATE reservations
      SET status = 'CANCELLED',
          payment_status = ?,
          refund_cents = ?,
          cancellation_reason = ?,
          cancelled_at = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      nextPaymentStatus,
      refundCents,
      options.reason?.trim() || 'Cancelled by guest request',
      nowIso,
      nowIso,
      existing.id
    );

    db.prepare(`
      INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
      VALUES ('reservation', ?, 'RESERVATION_CANCELLED', ?, ?, ?)
    `).run(
      code,
      actor,
      JSON.stringify({ refundCents, releasedNights: stayDates.length, rooms: existing.rooms, reason: options.reason }),
      nowIso
    );

    const updated = db.prepare('SELECT * FROM reservations WHERE id = ?').get(existing.id) as ReservationRecord;
    return {
      reservation: serializeReservation(updated),
      refundCents,
    };
  });

  return tx.immediate();
}

const VALID_TRANSITIONS: Record<ReservationStatus, ReservationStatus[]> = {
  CONFIRMED: ['CHECKED_IN', 'NO_SHOW', 'CANCELLED'],
  MODIFIED: ['CHECKED_IN', 'NO_SHOW', 'CANCELLED'],
  CHECKED_IN: ['CHECKED_OUT'],
  CHECKED_OUT: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export function transitionReservationStatus(
  db: AppDatabase,
  confirmationCode: string,
  targetStatus: ReservationStatus,
  reason?: string
) {
  if (targetStatus === 'CANCELLED') {
    return cancelReservation(db, confirmationCode, { actor: 'extranet', reason: reason ?? 'Cancelled via Extranet' });
  }

  const code = confirmationCode.trim().toUpperCase();
  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT * FROM reservations WHERE confirmation_code = ?')
      .get(code) as ReservationRecord | undefined;

    if (!existing) {
      throw AppError.notFound('RESERVATION_NOT_FOUND', `Reservation ${code} was not found.`);
    }

    const allowed = VALID_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(targetStatus)) {
      throw AppError.unprocessable(
        'INVALID_STATUS_TRANSITION',
        `Cannot transition reservation from ${existing.status} to ${targetStatus}.`
      );
    }

    const nowIso = new Date().toISOString();
    let paymentStatus = existing.payment_status;
    if (targetStatus === 'CHECKED_IN' && paymentStatus === 'pending') {
      paymentStatus = 'authorized';
    } else if (targetStatus === 'CHECKED_OUT' && paymentStatus !== 'refunded') {
      paymentStatus = 'paid';
    }

    // If marked no-show, optionally release future remaining nights (keep first night as penalty record)
    if (targetStatus === 'NO_SHOW') {
      const stayDates = enumerateStayDates(existing.check_in, existing.check_out);
      const releaseStmt = db.prepare(`
        UPDATE room_inventory
        SET reserved_rooms = MAX(0, reserved_rooms - ?)
        WHERE room_type_id = ? AND stay_date = ?
      `);
      for (const date of stayDates.slice(1)) {
        releaseStmt.run(existing.rooms, existing.room_type_id, date);
      }
    }

    db.prepare(`
      UPDATE reservations SET status = ?, payment_status = ?, updated_at = ? WHERE id = ?
    `).run(targetStatus, paymentStatus, nowIso, existing.id);

    db.prepare(`
      INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
      VALUES ('reservation', ?, ?, 'extranet', ?, ?)
    `).run(code, `STATUS_${targetStatus}`, JSON.stringify({ from: existing.status, to: targetStatus, reason }), nowIso);

    const updated = db.prepare('SELECT * FROM reservations WHERE id = ?').get(existing.id) as ReservationRecord;
    return { reservation: serializeReservation(updated) };
  });

  return tx.immediate();
}
