import type { AppDatabase } from '../db/database.js';
import type { PropertyRecord, RatePlanRecord, ReviewRecord, RoomTypeRecord } from '../types/domain.js';
import { addDays, computeFreeCancellationUntil, diffNights, todayUtcIso } from '../utils/dates.js';
import { generateId } from '../utils/codes.js';
import { AppError } from '../utils/errors.js';
import { computeRatePlanNightlyCents, ensureInventoryRow, validateStayDates } from './pricingService.js';

export interface SearchPropertiesQuery {
  destination?: string;
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  children?: number;
  rooms?: number;
  minPrice?: number;
  maxPrice?: number;
  stars?: number[];
  propertyTypes?: string[];
  freeCancellation?: boolean;
  breakfastIncluded?: boolean;
  minScore?: number;
  amenities?: string[];
  sortBy?: 'recommended' | 'price_asc' | 'price_desc' | 'rating_desc' | 'stars_desc';
}

export interface RoomOffer {
  id: string;
  name: string;
  description: string;
  bedConfiguration: string;
  sizeSqm: number;
  maxAdults: number;
  maxChildren: number;
  amenities: string[];
  imageUrl: string;
  viewType: string;
  availableRooms: number;
  minStayNightsRequired: number;
  isAvailableForStay: boolean;
  unavailableReason: string | null;
  ratePlans: Array<{
    id: string;
    code: string;
    name: string;
    description: string;
    mealPlan: string;
    isRefundable: boolean;
    freeCancellationHours: number;
    freeCancellationUntil: string | null;
    prepaymentRequired: boolean;
    payAtPropertyAllowed: boolean;
    nightlyAverageCents: number;
    roomSubtotalCents: number;
    nightlyRates: Array<{ date: string; baseNightlyCents: number; ratePlanNightlyCents: number }>;
  }>;
}

function mapPropertySummary(p: PropertyRecord) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    propertyType: p.property_type,
    starRating: p.star_rating,
    city: p.city,
    country: p.country,
    address: p.address,
    neighborhood: p.neighborhood,
    latitude: p.latitude,
    longitude: p.longitude,
    shortDescription: p.short_description,
    description: p.description,
    coverImage: p.cover_image,
    gallery: JSON.parse(p.gallery_json) as string[],
    amenities: JSON.parse(p.amenities_json) as string[],
    checkInFrom: p.check_in_from,
    checkInUntil: p.check_in_until,
    checkOutUntil: p.check_out_until,
    childrenPolicy: p.children_policy,
    petsPolicy: p.pets_policy,
    reviewScore: p.review_score,
    reviewCount: p.review_count,
    distanceCenterKm: p.distance_center_km,
    isFeatured: p.is_featured === 1,
  };
}

function evaluateRoomOffers(
  db: AppDatabase,
  property: PropertyRecord,
  checkIn: string,
  checkOut: string,
  adults: number,
  children: number,
  roomsRequested: number
): RoomOffer[] {
  const { nights, stayDates } = validateStayDates(checkIn, checkOut);
  const roomTypes = db
    .prepare('SELECT * FROM room_types WHERE property_id = ? ORDER BY base_rate_cents ASC')
    .all(property.id) as RoomTypeRecord[];

  const ratePlanStmt = db.prepare('SELECT * FROM rate_plans WHERE room_type_id = ? ORDER BY price_multiplier DESC, fixed_addon_cents ASC');

  return roomTypes.map((room) => {
    const ratePlans = ratePlanStmt.all(room.id) as RatePlanRecord[];
    let minAvailable = Number.POSITIVE_INFINITY;
    let maxMinStay = 1;
    let stopSellHit: string | null = null;

    const baseNightlies: Array<{ date: string; baseNightlyCents: number }> = [];

    for (const date of stayDates) {
      const inv = ensureInventoryRow(db, room, date);
      if (inv.stop_sell === 1 && !stopSellHit) {
        stopSellHit = date;
      }
      if (inv.min_stay_nights > maxMinStay) {
        maxMinStay = inv.min_stay_nights;
      }
      const avail = Math.max(0, inv.total_rooms - inv.reserved_rooms - inv.blocked_rooms);
      if (avail < minAvailable) minAvailable = avail;
      baseNightlies.push({ date, baseNightlyCents: inv.price_cents });
    }

    const availableRooms = Number.isFinite(minAvailable) ? minAvailable : 0;
    const fitsAdults = adults <= room.max_adults * roomsRequested;
    const fitsChildren = children <= room.max_children * roomsRequested;

    let unavailableReason: string | null = null;
    if (stopSellHit) {
      unavailableReason = `Closed for arrival/stay on ${stopSellHit}`;
    } else if (nights < maxMinStay) {
      unavailableReason = `Minimum ${maxMinStay}-night stay required`;
    } else if (availableRooms < roomsRequested) {
      unavailableReason = availableRooms === 0 ? 'Sold out for selected dates' : `Only ${availableRooms} left`;
    } else if (!fitsAdults || !fitsChildren) {
      unavailableReason = `Sleeps up to ${room.max_adults} adults, ${room.max_children} children per room`;
    }

    const mappedPlans = ratePlans.map((rp) => {
      const nightlyRates = baseNightlies.map((n) => ({
        date: n.date,
        baseNightlyCents: n.baseNightlyCents,
        ratePlanNightlyCents: computeRatePlanNightlyCents(n.baseNightlyCents, rp),
      }));
      const singleSubtotal = nightlyRates.reduce((acc, r) => acc + r.ratePlanNightlyCents, 0);
      const roomSubtotalCents = singleSubtotal * roomsRequested;
      const nightlyAverageCents = Math.round(singleSubtotal / nights);

      return {
        id: rp.id,
        code: rp.code,
        name: rp.name,
        description: rp.description,
        mealPlan: rp.meal_plan,
        isRefundable: rp.is_refundable === 1,
        freeCancellationHours: rp.free_cancellation_hours,
        freeCancellationUntil: computeFreeCancellationUntil(
          checkIn,
          property.check_in_from,
          rp.free_cancellation_hours,
          rp.is_refundable === 1
        ),
        prepaymentRequired: rp.prepayment_required === 1,
        payAtPropertyAllowed: rp.pay_at_property_allowed === 1,
        nightlyAverageCents,
        roomSubtotalCents,
        nightlyRates,
      };
    });

    return {
      id: room.id,
      name: room.name,
      description: room.description,
      bedConfiguration: room.bed_configuration,
      sizeSqm: room.size_sqm,
      maxAdults: room.max_adults,
      maxChildren: room.max_children,
      amenities: JSON.parse(room.amenities_json) as string[],
      imageUrl: room.image_url,
      viewType: room.view_type,
      availableRooms,
      minStayNightsRequired: maxMinStay,
      isAvailableForStay: unavailableReason === null,
      unavailableReason,
      ratePlans: mappedPlans,
    };
  });
}

export function getDestinations(db: AppDatabase) {
  const rows = db
    .prepare(
      `SELECT city, country, COUNT(*) as propertyCount, MIN(cover_image) as image
       FROM properties
       GROUP BY city, country
       ORDER BY propertyCount DESC, city ASC`
    )
    .all() as Array<{ city: string; country: string; propertyCount: number; image: string }>;
  return rows;
}

export function searchProperties(db: AppDatabase, query: SearchPropertiesQuery) {
  const today = todayUtcIso();
  const checkIn = query.checkIn && query.checkIn.length > 0 ? query.checkIn : addDays(today, 3);
  const checkOut = query.checkOut && query.checkOut.length > 0 ? query.checkOut : addDays(checkIn, 2);
  const adults = query.adults && query.adults > 0 ? query.adults : 2;
  const children = query.children && query.children >= 0 ? query.children : 0;
  const rooms = query.rooms && query.rooms > 0 ? query.rooms : 1;
  const nights = diffNights(checkIn, checkOut);

  validateStayDates(checkIn, checkOut);

  let sql = 'SELECT * FROM properties WHERE 1=1';
  const params: unknown[] = [];

  if (query.destination && query.destination.trim().length > 0) {
    const term = query.destination.trim().toLowerCase();
    sql += ` AND (LOWER(city) LIKE '%${term}%' OR LOWER(country) LIKE '%${term}%' OR LOWER(name) LIKE '%${term}%' OR LOWER(neighborhood) LIKE '%${term}%')`;
  }

  if (query.stars && query.stars.length > 0) {
    sql += ` AND star_rating IN (${query.stars.map(() => '?').join(',')})`;
    params.push(...query.stars);
  }

  if (query.propertyTypes && query.propertyTypes.length > 0) {
    sql += ` AND property_type IN (${query.propertyTypes.map(() => '?').join(',')})`;
    params.push(...query.propertyTypes);
  }

  if (query.minScore !== undefined && query.minScore > 0) {
    sql += ' AND review_score >= ?';
    params.push(query.minScore);
  }

  const properties = db.prepare(sql).all(...params) as PropertyRecord[];

  const results = properties
    .map((p) => {
      const summary = mapPropertySummary(p);

      if (query.amenities && query.amenities.length > 0) {
        const lowerAmenities = new Set(summary.amenities.map((a) => a.toLowerCase()));
        const hasAll = query.amenities.every((a) => lowerAmenities.has(a.toLowerCase()));
        if (!hasAll) return null;
      }

      const roomOffers = evaluateRoomOffers(db, p, checkIn, checkOut, adults, children, rooms);
      const bookableRooms = roomOffers.filter((r) => r.isAvailableForStay);

      const candidatePlans = bookableRooms.flatMap((r) =>
        r.ratePlans
          .filter((rp) => {
            if (query.freeCancellation && !rp.isRefundable) return false;
            if (query.breakfastIncluded && rp.mealPlan !== 'breakfast_included') return false;
            return true;
          })
          .map((rp) => ({ room: r, ratePlan: rp }))
      );

      if (candidatePlans.length === 0) return null;

      candidatePlans.sort((a, b) => a.ratePlan.nightlyAverageCents - b.ratePlan.nightlyAverageCents);
      const best = candidatePlans[0];
      const lowestNightlyCents = best.ratePlan.nightlyAverageCents;

      if (query.minPrice !== undefined && lowestNightlyCents < query.minPrice * 100) return null;
      if (query.maxPrice !== undefined && lowestNightlyCents > query.maxPrice * 100) return null;

      const hasFreeCancellation = candidatePlans.some((c) => c.ratePlan.isRefundable);
      const hasBreakfastIncluded = candidatePlans.some((c) => c.ratePlan.mealPlan === 'breakfast_included');

      return {
        ...summary,
        nights,
        roomsRequested: rooms,
        startingNightlyCents: lowestNightlyCents,
        startingSubtotalCents: best.ratePlan.roomSubtotalCents,
        bestRoomName: best.room.name,
        bestBedConfig: best.room.bedConfiguration,
        bestRatePlanName: best.ratePlan.name,
        roomsRemaining: best.room.availableRooms,
        hasFreeCancellation,
        hasBreakfastIncluded,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  switch (query.sortBy) {
    case 'price_asc':
      results.sort((a, b) => a.startingNightlyCents - b.startingNightlyCents);
      break;
    case 'price_desc':
      results.sort((a, b) => b.startingNightlyCents - a.startingNightlyCents);
      break;
    case 'rating_desc':
      results.sort((a, b) => b.reviewScore - a.reviewScore || b.reviewCount - a.reviewCount);
      break;
    case 'stars_desc':
      results.sort((a, b) => b.starRating - a.starRating || b.reviewScore - a.reviewScore);
      break;
    case 'recommended':
    default:
      results.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.reviewScore - a.reviewScore);
      break;
  }

  return {
    criteria: { checkIn, checkOut, nights, adults, children, rooms, destination: query.destination ?? '' },
    total: results.length,
    properties: results,
  };
}

export function getPropertyDetail(
  db: AppDatabase,
  idOrSlug: string,
  options: { checkIn?: string; checkOut?: string; adults?: number; children?: number; rooms?: number }
) {
  const property = db
    .prepare('SELECT * FROM properties WHERE id = ? OR slug = ?')
    .get(idOrSlug, idOrSlug) as PropertyRecord | undefined;

  if (!property) {
    throw AppError.notFound('PROPERTY_NOT_FOUND', `Property "${idOrSlug}" was not found.`);
  }

  const today = todayUtcIso();
  const checkIn = options.checkIn && options.checkIn.length > 0 ? options.checkIn : addDays(today, 3);
  const checkOut = options.checkOut && options.checkOut.length > 0 ? options.checkOut : addDays(checkIn, 2);
  const adults = options.adults && options.adults > 0 ? options.adults : 2;
  const children = options.children && options.children >= 0 ? options.children : 0;
  const rooms = options.rooms && options.rooms > 0 ? options.rooms : 1;
  const nights = diffNights(checkIn, checkOut);

  const roomOffers = evaluateRoomOffers(db, property, checkIn, checkOut, adults, children, rooms);
  const reviews = db
    .prepare('SELECT * FROM reviews WHERE property_id = ? ORDER BY created_at DESC')
    .all(property.id) as ReviewRecord[];

  const reviewBreakdown =
    reviews.length > 0
      ? {
          cleanliness: round1(avg(reviews.map((r) => r.score_cleanliness))),
          comfort: round1(avg(reviews.map((r) => r.score_comfort))),
          location: round1(avg(reviews.map((r) => r.score_location))),
          staff: round1(avg(reviews.map((r) => r.score_staff))),
          value: round1(avg(reviews.map((r) => r.score_value))),
        }
      : { cleanliness: 0, comfort: 0, location: 0, staff: 0, value: 0 };

  return {
    property: mapPropertySummary(property),
    searchCriteria: { checkIn, checkOut, nights, adults, children, rooms },
    rooms: roomOffers,
    reviewBreakdown,
    reviews: reviews.map((r) => ({
      id: r.id,
      guestName: r.guest_name,
      guestCountry: r.guest_country,
      travelerType: r.traveler_type,
      cleanliness: r.score_cleanliness,
      comfort: r.score_comfort,
      location: r.score_location,
      staff: r.score_staff,
      value: r.score_value,
      overallScore: r.overall_score,
      title: r.title,
      comment: r.comment,
      createdAt: r.created_at,
    })),
  };
}

export interface CreateReviewInput {
  propertyId: string;
  reservationId?: string;
  guestName: string;
  guestCountry: string;
  travelerType: string;
  cleanliness: number;
  comfort: number;
  location: number;
  staff: number;
  value: number;
  title: string;
  comment: string;
}

export function createReview(db: AppDatabase, input: CreateReviewInput) {
  const tx = db.transaction(() => {
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(input.propertyId) as
      | { id: string }
      | undefined;
    if (!property) {
      throw AppError.notFound('PROPERTY_NOT_FOUND', 'Property not found.');
    }

    if (input.reservationId) {
      const existing = db
        .prepare('SELECT id FROM reviews WHERE reservation_id = ?')
        .get(input.reservationId) as { id: string } | undefined;
      if (existing) {
        throw AppError.conflict('REVIEW_EXISTS', 'A review has already been submitted for this reservation.');
      }
    }

    const overall = round1((input.cleanliness + input.comfort + input.location + input.staff + input.value) / 5);
    const id = generateId('rev');
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO reviews (
        id, property_id, reservation_id, guest_name, guest_country, traveler_type,
        score_cleanliness, score_comfort, score_location, score_staff, score_value,
        overall_score, title, comment, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.propertyId,
      input.reservationId ?? null,
      input.guestName.trim(),
      input.guestCountry.trim(),
      input.travelerType.trim(),
      input.cleanliness,
      input.comfort,
      input.location,
      input.staff,
      input.value,
      overall,
      input.title.trim(),
      input.comment.trim(),
      createdAt
    );

    const agg = db
      .prepare('SELECT AVG(overall_score) as avgScore, COUNT(*) as cnt FROM reviews WHERE property_id = ?')
      .get(input.propertyId) as { avgScore: number; cnt: number };

    db.prepare('UPDATE properties SET review_score = ?, review_count = ? WHERE id = ?').run(
      round1(agg.avgScore),
      agg.cnt,
      input.propertyId
    );

    db.prepare(`
      INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
      VALUES ('review', ?, 'REVIEW_CREATED', 'guest', ?, ?)
    `).run(id, JSON.stringify({ propertyId: input.propertyId, overall }), createdAt);

    return {
      id,
      propertyId: input.propertyId,
      overallScore: overall,
      createdAt,
      updatedPropertyScore: round1(agg.avgScore),
      updatedReviewCount: agg.cnt,
    };
  });

  return tx();
}

function avg(nums: number[]): number {
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function round1(num: number): number {
  return Math.round(num * 10) / 10;
}
