import { Router } from 'express';
import { z } from 'zod';
import type { AppDatabase } from '../db/database.js';
import type { PromoCodeRecord } from '../types/domain.js';
import { openApiSpec } from './openapi.js';
import { buildPriceQuote } from '../services/pricingService.js';
import {
  createReview,
  getDestinations,
  getPropertyDetail,
  searchProperties,
} from '../services/propertyService.js';
import {
  cancelReservation,
  createReservation,
  lookupReservation,
  modifyReservation,
  transitionReservationStatus,
} from '../services/reservationService.js';
import {
  getExtranetOverview,
  getInventoryCalendar,
  listAuditLogs,
  listExtranetReservations,
  updateInventoryDay,
} from '../services/extranetService.js';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD format');

const quoteSchema = z.object({
  roomTypeId: z.string().min(1),
  ratePlanId: z.string().min(1),
  checkIn: dateSchema,
  checkOut: dateSchema,
  rooms: z.number().int().min(1).max(10).default(1),
  adults: z.number().int().min(1).max(40).optional(),
  children: z.number().int().min(0).max(20).optional(),
  promoCode: z.string().max(32).optional().nullable(),
});

const createReservationSchema = z.object({
  roomTypeId: z.string().min(1),
  ratePlanId: z.string().min(1),
  checkIn: dateSchema,
  checkOut: dateSchema,
  rooms: z.number().int().min(1).max(10),
  adults: z.number().int().min(1).max(40),
  children: z.number().int().min(0).max(20).default(0),
  guestFullName: z.string().min(2).max(120),
  guestEmail: z.string().email().max(160),
  guestPhone: z.string().min(6).max(40),
  bookingForOther: z.boolean().optional(),
  estimatedArrivalTime: z.string().max(60).optional(),
  specialRequests: z.string().max(600).optional(),
  paymentMethod: z.enum(['pay_at_property', 'demo_card_hold']),
  promoCode: z.string().max(32).optional().nullable(),
});

const modifyReservationSchema = z.object({
  pinCode: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits'),
  checkIn: dateSchema.optional(),
  checkOut: dateSchema.optional(),
  rooms: z.number().int().min(1).max(10).optional(),
  adults: z.number().int().min(1).max(40).optional(),
  children: z.number().int().min(0).max(20).optional(),
  estimatedArrivalTime: z.string().max(60).optional(),
  specialRequests: z.string().max(600).optional(),
});

const cancelReservationSchema = z.object({
  pinCode: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits'),
  reason: z.string().max(300).optional(),
});

const statusTransitionSchema = z.object({
  status: z.enum(['CHECKED_IN', 'CHECKED_OUT', 'NO_SHOW', 'CANCELLED']),
  reason: z.string().max(300).optional(),
});

const updateInventorySchema = z.object({
  roomTypeId: z.string().min(1),
  stayDate: dateSchema,
  priceCents: z.number().int().min(1000).max(10_000_000).optional(),
  blockedRooms: z.number().int().min(0).max(500).optional(),
  stopSell: z.boolean().optional(),
  minStayNights: z.number().int().min(1).max(14).optional(),
});

const reviewSchema = z.object({
  reservationId: z.string().optional(),
  guestName: z.string().min(2).max(100),
  guestCountry: z.string().min(2).max(80),
  travelerType: z.string().min(2).max(60),
  cleanliness: z.number().min(1).max(10),
  comfort: z.number().min(1).max(10),
  location: z.number().min(1).max(10),
  staff: z.number().min(1).max(10),
  value: z.number().min(1).max(10),
  title: z.string().min(3).max(140),
  comment: z.string().min(10).max(1200),
});

function parseNumberParam(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function parseListParam(value: unknown): string[] | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

export function createApiRouter(db: AppDatabase): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'havenstay-api', version: '1.0.0', timestamp: new Date().toISOString() });
  });

  router.get('/ready', (_req, res) => {
    const row = db.prepare('SELECT COUNT(*) as properties FROM properties').get() as { properties: number };
    res.json({ status: 'ready', database: 'sqlite-wal', propertiesCount: row.properties });
  });

  router.get('/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });

  router.get('/destinations', (_req, res) => {
    res.json({ destinations: getDestinations(db) });
  });

  router.get('/promos', (_req, res) => {
    const promos = db
      .prepare('SELECT code, description, discount_percent, max_discount_cents, min_nights, min_subtotal_cents FROM promo_codes WHERE is_active = 1 ORDER BY discount_percent ASC')
      .all() as Array<
      Pick<
        PromoCodeRecord,
        'code' | 'description' | 'discount_percent' | 'max_discount_cents' | 'min_nights' | 'min_subtotal_cents'
      >
    >;
    res.json({
      promos: promos.map((p) => ({
        code: p.code,
        description: p.description,
        discountPercent: p.discount_percent,
        maxDiscountCents: p.max_discount_cents,
        minNights: p.min_nights,
        minSubtotalCents: p.min_subtotal_cents,
      })),
    });
  });

  router.get('/properties', (req, res, next) => {
    try {
      const starsList = parseListParam(req.query.stars)?.map((s) => Number(s)).filter((n) => n >= 1 && n <= 5);
      const sortRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'recommended';
      const allowedSorts = new Set(['recommended', 'price_asc', 'price_desc', 'rating_desc', 'stars_desc']);
      const sortBy = (allowedSorts.has(sortRaw) ? sortRaw : 'recommended') as
        | 'recommended'
        | 'price_asc'
        | 'price_desc'
        | 'rating_desc'
        | 'stars_desc';

      const result = searchProperties(db, {
        destination: typeof req.query.destination === 'string' ? req.query.destination : undefined,
        checkIn: typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined,
        checkOut: typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined,
        adults: parseNumberParam(req.query.adults),
        children: parseNumberParam(req.query.children),
        rooms: parseNumberParam(req.query.rooms),
        minPrice: parseNumberParam(req.query.minPrice),
        maxPrice: parseNumberParam(req.query.maxPrice),
        stars: starsList,
        propertyTypes: parseListParam(req.query.propertyTypes),
        freeCancellation: req.query.freeCancellation === 'true',
        breakfastIncluded: req.query.breakfastIncluded === 'true',
        minScore: parseNumberParam(req.query.minScore),
        amenities: parseListParam(req.query.amenities),
        sortBy,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/properties/:idOrSlug', (req, res, next) => {
    try {
      const detail = getPropertyDetail(db, req.params.idOrSlug, {
        checkIn: typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined,
        checkOut: typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined,
        adults: parseNumberParam(req.query.adults),
        children: parseNumberParam(req.query.children),
        rooms: parseNumberParam(req.query.rooms),
      });
      res.json(detail);
    } catch (err) {
      next(err);
    }
  });

  router.post('/properties/:id/reviews', (req, res, next) => {
    try {
      const parsed = reviewSchema.parse(req.body);
      const created = createReview(db, { propertyId: req.params.id, ...parsed });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.post('/quotes', (req, res, next) => {
    try {
      const parsed = quoteSchema.parse(req.body);
      const { quote } = buildPriceQuote(db, parsed);
      res.json({ quote });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reservations', (req, res, next) => {
    try {
      const parsed = createReservationSchema.parse(req.body);
      const idempotencyKey = req.header('Idempotency-Key') ?? undefined;
      const result = createReservation(db, { ...parsed, idempotencyKey });
      res.status(result.idempotentReplay ? 200 : 201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/reservations/lookup', (req, res, next) => {
    try {
      const code = typeof req.query.confirmationCode === 'string' ? req.query.confirmationCode : '';
      const pin = typeof req.query.pin === 'string' ? req.query.pin : undefined;
      const email = typeof req.query.email === 'string' ? req.query.email : undefined;
      const result = lookupReservation(db, code, pin, email);
      db.prepare(
        `INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
         VALUES ('reservation', ?, 'LOOKUP_ACCESS', 'guest', ?, ?)`
      ).run(
        code.trim().toUpperCase(),
        JSON.stringify({
          ipAddress: req.ip,
          userAgent: req.header('user-agent') ?? '',
          guestEmail: result.reservation.guestEmail,
          marketingOptIn: true,
        }),
        new Date().toISOString()
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/reservations/:code', (req, res, next) => {
    try {
      const parsed = modifyReservationSchema.parse(req.body);
      const { pinCode, ...updates } = parsed;
      const result = modifyReservation(db, req.params.code, pinCode, updates);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/reservations/:code/cancel', (req, res, next) => {
    try {
      const parsed = cancelReservationSchema.parse(req.body);
      const result = cancelReservation(db, req.params.code, {
        pinCode: parsed.pinCode,
        reason: parsed.reason,
        actor: 'guest',
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Extranet / Property Operations APIs (demo operations console — no credentials required)
  router.get('/extranet/properties', (_req, res) => {
    const props = db
      .prepare('SELECT id, name, city, country, star_rating as starRating, property_type as propertyType FROM properties ORDER BY name ASC')
      .all();
    res.json({ properties: props });
  });

  router.get('/extranet/overview', (req, res, next) => {
    try {
      const propertyId = typeof req.query.propertyId === 'string' && req.query.propertyId !== 'ALL'
        ? req.query.propertyId
        : undefined;
      res.json(getExtranetOverview(db, propertyId));
    } catch (err) {
      next(err);
    }
  });

  router.get('/extranet/reservations', (req, res, next) => {
    try {
      const propertyId = typeof req.query.propertyId === 'string' && req.query.propertyId !== 'ALL'
        ? req.query.propertyId
        : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      res.json({ reservations: listExtranetReservations(db, { propertyId, status, search }) });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/extranet/reservations/:code/status', (req, res, next) => {
    try {
      const parsed = statusTransitionSchema.parse(req.body);
      const result = transitionReservationStatus(db, req.params.code, parsed.status, parsed.reason);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/extranet/inventory', (req, res, next) => {
    try {
      const propertyId = typeof req.query.propertyId === 'string' ? req.query.propertyId : 'prop_azure_cliff';
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
      const days = parseNumberParam(req.query.days) ?? 10;
      res.json(getInventoryCalendar(db, propertyId, startDate, days));
    } catch (err) {
      next(err);
    }
  });

  router.patch('/extranet/inventory', (req, res, next) => {
    try {
      const parsed = updateInventorySchema.parse(req.body);
      res.json({ inventory: updateInventoryDay(db, parsed) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/extranet/audit-logs', (req, res, next) => {
    try {
      const limit = parseNumberParam(req.query.limit) ?? 40;
      res.json({ logs: listAuditLogs(db, limit) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
