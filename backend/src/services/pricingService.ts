import type { AppDatabase } from '../db/database.js';
import { config } from '../config/env.js';
import type {
  NightlyRateBreakdown,
  PriceQuote,
  PromoCodeRecord,
  PropertyRecord,
  RatePlanRecord,
  RoomInventoryRecord,
  RoomTypeRecord,
} from '../types/domain.js';
import {
  computeFreeCancellationUntil,
  diffNights,
  enumerateStayDates,
  isValidIsoDate,
  isWeekendNight,
  todayUtcIso,
} from '../utils/dates.js';
import { AppError } from '../utils/errors.js';

export interface QuoteInput {
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  adults?: number;
  children?: number;
  promoCode?: string | null;
  excludeReservationInventory?: {
    roomTypeId: string;
    checkIn: string;
    checkOut: string;
    rooms: number;
  };
}

export const MAX_STAY_NIGHTS = 30;

export function validateStayDates(checkIn: string, checkOut: string): { nights: number; stayDates: string[] } {
  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) {
    throw AppError.badRequest('INVALID_DATES', 'Check-in and check-out must be valid YYYY-MM-DD dates.');
  }
  const today = todayUtcIso();
  if (checkIn < today) {
    throw AppError.badRequest('CHECK_IN_PAST', 'Check-in date cannot be in the past.');
  }
  if (checkOut <= checkIn) {
    throw AppError.badRequest('INVALID_DATE_RANGE', 'Check-out date must be after check-in date.');
  }
  const nights = diffNights(checkIn, checkOut);
  if (nights > MAX_STAY_NIGHTS) {
    throw AppError.badRequest('MAX_STAY_EXCEEDED', `Maximum stay length per reservation is ${MAX_STAY_NIGHTS} nights.`);
  }
  return { nights, stayDates: enumerateStayDates(checkIn, checkOut) };
}

export function computeRatePlanNightlyCents(baseNightlyCents: number, ratePlan: RatePlanRecord): number {
  const scaled = Math.round((baseNightlyCents * ratePlan.price_multiplier) / 100) * 100;
  return Math.max(1000, scaled + ratePlan.fixed_addon_cents);
}

export function validatePromoCode(
  db: AppDatabase,
  rawCode: string,
  nights: number,
  subtotalCents: number
): { code: string; discountCents: number; description: string } {
  var code = rawCode.trim().toUpperCase();
  var promo: any = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(code);
  console.log('Checking promo code:', code, nights, subtotalCents);

  if (!promo) {
    throw AppError.badRequest('PROMO_NOT_FOUND', `Promo code "${code}" does not exist.`);
  }
  if (promo.is_active != 1) {
    throw AppError.badRequest('PROMO_INACTIVE', `Promo code "${code}" is inactive.`);
  }

  const today = todayUtcIso();
  if (today < promo.valid_from || today > promo.valid_until) {
    throw AppError.badRequest('PROMO_OUTSIDE_VALIDITY', `Promo code "${code}" is not valid today.`);
  }
  if (promo.used_count >= promo.max_uses) {
    throw AppError.badRequest('PROMO_MAX_USES_REACHED', `Promo code "${code}" has reached its redemption limit.`);
  }
  if (nights < promo.min_nights) {
    throw AppError.badRequest(
      'PROMO_MIN_NIGHTS_NOT_MET',
      `Promo code "${code}" requires a minimum stay of ${promo.min_nights} nights.`
    );
  }
  if (subtotalCents < promo.min_subtotal_cents) {
    const minUsd = (promo.min_subtotal_cents / 100).toFixed(2);
    throw AppError.unprocessable(
      'PROMO_MIN_SPEND',
      `Promo code "${code}" requires a minimum room subtotal of $${minUsd}.`
    );
  }

  const rawDiscount = Math.round((subtotalCents * promo.discount_percent) / 100);
  const discountCents = Math.min(rawDiscount, promo.max_discount_cents, subtotalCents);
  return { code: promo.code, discountCents, description: promo.description };
}

export function ensureInventoryRow(
  db: AppDatabase,
  roomType: RoomTypeRecord,
  stayDate: string
): RoomInventoryRecord {
  const existing = db
    .prepare('SELECT * FROM room_inventory WHERE room_type_id = ? AND stay_date = ?')
    .get(roomType.id, stayDate) as RoomInventoryRecord | undefined;

  if (existing) {
    return existing;
  }

  const priceCents = isWeekendNight(stayDate)
    ? Math.round((roomType.base_rate_cents * 1.18) / 100) * 100
    : roomType.base_rate_cents;

  db.prepare(`
    INSERT OR IGNORE INTO room_inventory (
      room_type_id, stay_date, total_rooms, reserved_rooms, blocked_rooms,
      price_cents, stop_sell, min_stay_nights
    ) VALUES (?, ?, ?, 0, 0, ?, 0, 1)
  `).run(roomType.id, stayDate, roomType.total_inventory, priceCents);

  return db
    .prepare('SELECT * FROM room_inventory WHERE room_type_id = ? AND stay_date = ?')
    .get(roomType.id, stayDate) as RoomInventoryRecord;
}

export function buildPriceQuote(db: AppDatabase, input: QuoteInput): {
  quote: PriceQuote;
  property: PropertyRecord;
  roomType: RoomTypeRecord;
  ratePlan: RatePlanRecord;
  stayDates: string[];
} {
  const { nights, stayDates } = validateStayDates(input.checkIn, input.checkOut);
  if (!Number.isInteger(input.rooms) || input.rooms < 1 || input.rooms > 10) {
    throw AppError.badRequest('INVALID_ROOMS', 'Rooms requested must be between 1 and 10.');
  }

  const roomType = db.prepare('SELECT * FROM room_types WHERE id = ?').get(input.roomTypeId) as
    | RoomTypeRecord
    | undefined;
  if (!roomType) {
    throw AppError.notFound('ROOM_TYPE_NOT_FOUND', 'Selected room type was not found.');
  }

  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(roomType.property_id) as
    | PropertyRecord
    | undefined;
  if (!property) {
    throw AppError.notFound('PROPERTY_NOT_FOUND', 'Property was not found.');
  }

  const ratePlan = db
    .prepare('SELECT * FROM rate_plans WHERE id = ? AND room_type_id = ?')
    .get(input.ratePlanId, roomType.id) as RatePlanRecord | undefined;
  if (!ratePlan) {
    throw AppError.notFound('RATE_PLAN_NOT_FOUND', 'Selected rate plan was not found for this room type.');
  }

  if (input.adults !== undefined) {
    const maxAdultsTotal = roomType.max_adults * input.rooms;
    if (input.adults > maxAdultsTotal) {
      throw AppError.badRequest(
        'OCCUPANCY_EXCEEDED',
        `${roomType.name} allows up to ${roomType.max_adults} adults per room (${maxAdultsTotal} total for ${input.rooms} room(s)).`
      );
    }
  }
  if (input.children !== undefined) {
    const maxChildrenTotal = roomType.max_children * input.rooms;
    if (input.children > maxChildrenTotal) {
      throw AppError.badRequest(
        'CHILDREN_OCCUPANCY_EXCEEDED',
        `${roomType.name} allows up to ${roomType.max_children} children per room (${maxChildrenTotal} total for ${input.rooms} room(s)).`
      );
    }
  }

  const excludedDates =
    input.excludeReservationInventory && input.excludeReservationInventory.roomTypeId === roomType.id
      ? new Set(
          enumerateStayDates(
            input.excludeReservationInventory.checkIn,
            input.excludeReservationInventory.checkOut
          )
        )
      : null;

  let minAvailable = Number.POSITIVE_INFINITY;
  const nightlyRates: NightlyRateBreakdown[] = [];

  for (const stayDate of stayDates) {
    const inv = ensureInventoryRow(db, roomType, stayDate);
    if (inv.stop_sell === 1) {
      throw AppError.conflict(
        'STOP_SELL_ACTIVE',
        `${roomType.name} is closed for sale on ${stayDate}.`,
        { stayDate }
      );
    }
    if (nights < inv.min_stay_nights) {
      throw AppError.badRequest(
        'MIN_STAY_NOT_MET',
        `A minimum stay of ${inv.min_stay_nights} nights is required for ${stayDate}.`,
        { stayDate, minStayNights: inv.min_stay_nights }
      );
    }

    const creditBack =
      excludedDates && excludedDates.has(stayDate) && input.excludeReservationInventory
        ? input.excludeReservationInventory.rooms
        : 0;
    const available = inv.total_rooms - inv.reserved_rooms - inv.blocked_rooms + creditBack;
    if (available < minAvailable) minAvailable = available;

    const ratePlanNightlyCents = computeRatePlanNightlyCents(inv.price_cents, ratePlan);
    nightlyRates.push({
      date: stayDate,
      baseNightlyCents: inv.price_cents,
      ratePlanNightlyCents,
    });
  }

  const availableRooms = Number.isFinite(minAvailable) ? Math.max(0, minAvailable) : 0;
  if (availableRooms < input.rooms) {
    throw AppError.conflict(
      'INSUFFICIENT_INVENTORY',
      availableRooms === 0
        ? `${roomType.name} is sold out for the selected dates.`
        : `Only ${availableRooms} room(s) left for ${roomType.name} on the selected dates.`,
      { availableRooms, requestedRooms: input.rooms }
    );
  }

  const singleRoomSubtotal = nightlyRates.reduce((sum, n) => sum + n.ratePlanNightlyCents, 0);
  const roomSubtotalCents = singleRoomSubtotal * input.rooms;

  let appliedPromoCode: string | null = null;
  let promoDiscountCents = 0;

  if (input.promoCode && input.promoCode.trim().length > 0) {
    const validated = validatePromoCode(db, input.promoCode, nights, roomSubtotalCents);
    appliedPromoCode = validated.code;
    promoDiscountCents = validated.discountCents;
  }

  const taxableSubtotalCents = Math.max(0, roomSubtotalCents - promoDiscountCents);
  const taxesCents = Math.round(taxableSubtotalCents * config.defaultTaxRate);
  const cityFeeCents = config.cityFeePerRoomNightCents * input.rooms * nights;
  const totalCents = taxableSubtotalCents + taxesCents + cityFeeCents;

  const freeCancellationUntil = computeFreeCancellationUntil(
    input.checkIn,
    property.check_in_from,
    ratePlan.free_cancellation_hours,
    ratePlan.is_refundable === 1
  );

  return {
    quote: {
      propertyId: property.id,
      roomTypeId: roomType.id,
      ratePlanId: ratePlan.id,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      nights,
      rooms: input.rooms,
      nightlyRates,
      roomSubtotalCents,
      promoCode: appliedPromoCode,
      promoDiscountCents,
      taxableSubtotalCents,
      taxesCents,
      cityFeeCents,
      totalCents,
      currency: 'USD',
      freeCancellationUntil,
      isRefundable: ratePlan.is_refundable === 1,
      availableRooms,
    },
    property,
    roomType,
    ratePlan,
    stayDates,
  };
}
