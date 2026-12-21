import type { AppDatabase } from '../db/database.js';
import type { AuditLogRecord, PropertyRecord, ReservationRecord, RoomTypeRecord } from '../types/domain.js';
import { addDays, enumerateStayDates, isValidIsoDate, todayUtcIso } from '../utils/dates.js';
import { AppError } from '../utils/errors.js';
import { ensureInventoryRow } from './pricingService.js';
import { serializeReservation } from './reservationService.js';

export function getExtranetOverview(db: AppDatabase, propertyId?: string) {
  const today = todayUtcIso();

  const whereProp = propertyId ? 'AND property_id = ?' : '';
  const propParams = propertyId ? [propertyId] : [];

  const activeBookings = db
    .prepare(`SELECT COUNT(*) as count FROM reservations WHERE status IN ('CONFIRMED', 'MODIFIED', 'CHECKED_IN') ${whereProp}`)
    .get(...propParams) as { count: number };

  const revenueRow = db
    .prepare(`SELECT COALESCE(SUM(total_cents - refund_cents), 0) as revenue FROM reservations WHERE status != 'CANCELLED' ${whereProp}`)
    .get(...propParams) as { revenue: number };

  const cancelledRevenueRow = db
    .prepare(`SELECT COALESCE(SUM(total_cents - refund_cents), 0) as fee FROM reservations WHERE status = 'CANCELLED' ${whereProp}`)
    .get(...propParams) as { fee: number };

  const arrivalsToday = db
    .prepare(`SELECT COUNT(*) as count FROM reservations WHERE check_in = ? AND status IN ('CONFIRMED', 'MODIFIED') ${whereProp}`)
    .get(today, ...propParams) as { count: number };

  const departuresToday = db
    .prepare(`SELECT COUNT(*) as count FROM reservations WHERE check_out = ? AND status = 'CHECKED_IN' ${whereProp}`)
    .get(today, ...propParams) as { count: number };

  const invJoin = propertyId
    ? `JOIN room_types rt ON rt.id = ri.room_type_id WHERE ri.stay_date BETWEEN ? AND ? AND rt.property_id = ?`
    : `WHERE ri.stay_date BETWEEN ? AND ?`;
  const invParams = propertyId ? [today, addDays(today, 13), propertyId] : [today, addDays(today, 13)];

  const occ = db
    .prepare(
      `SELECT COALESCE(SUM(ri.total_rooms), 0) as total, COALESCE(SUM(ri.reserved_rooms), 0) as reserved, COALESCE(SUM(ri.blocked_rooms), 0) as blocked
       FROM room_inventory ri ${invJoin}`
    )
    .get(...invParams) as { total: number; reserved: number; blocked: number };

  const sellable = Math.max(1, occ.total - occ.blocked);
  const occupancyRatePercent = Math.round((occ.reserved / sellable) * 1000) / 10;

  return {
    today,
    activeReservations: activeBookings.count,
    confirmedRevenueCents: revenueRow.revenue + cancelledRevenueRow.fee,
    arrivalsToday: arrivalsToday.count,
    departuresToday: departuresToday.count,
    occupancyRateNext14Days: occupancyRatePercent,
    totalRoomNightsNext14Days: occ.total,
    reservedRoomNightsNext14Days: occ.reserved,
    blockedRoomNightsNext14Days: occ.blocked,
  };
}

export function listExtranetReservations(
  db: AppDatabase,
  options: { propertyId?: string; status?: string; search?: string }
) {
  let sql = 'SELECT * FROM reservations WHERE 1=1';
  const params: unknown[] = [];

  if (options.propertyId) {
    sql += ' AND property_id = ?';
    params.push(options.propertyId);
  }
  if (options.status && options.status !== 'ALL') {
    sql += ' AND status = ?';
    params.push(options.status);
  }
  if (options.search && options.search.trim().length > 0) {
    const term = `%${options.search.trim().toLowerCase()}%`;
    sql += ' AND (LOWER(confirmation_code) LIKE ? OR LOWER(guest_full_name) LIKE ? OR LOWER(guest_email) LIKE ?)';
    params.push(term, term, term);
  }

  sql += ' ORDER BY created_at DESC LIMIT 200';
  const rows = db.prepare(sql).all(...params) as ReservationRecord[];
  return rows.map(serializeReservation);
}

export function getInventoryCalendar(
  db: AppDatabase,
  propertyId: string,
  startDate?: string,
  days = 10
) {
  const property = db.prepare('SELECT id, name, city, country FROM properties WHERE id = ?').get(propertyId) as
    | Pick<PropertyRecord, 'id' | 'name' | 'city' | 'country'>
    | undefined;
  if (!property) {
    throw AppError.notFound('PROPERTY_NOT_FOUND', 'Property not found.');
  }

  const start = startDate && isValidIsoDate(startDate) ? startDate : todayUtcIso();
  const clampedDays = Math.min(Math.max(days, 1), 31);
  const end = addDays(start, clampedDays);
  const dates = enumerateStayDates(start, end);

  const roomTypes = db
    .prepare('SELECT * FROM room_types WHERE property_id = ? ORDER BY base_rate_cents ASC')
    .all(propertyId) as RoomTypeRecord[];

  const matrix = roomTypes.map((rt) => ({
    roomTypeId: rt.id,
    roomTypeName: rt.name,
    totalInventory: rt.total_inventory,
    baseRateCents: rt.base_rate_cents,
    days: dates.map((d) => {
      const inv = ensureInventoryRow(db, rt, d);
      return {
        date: d,
        totalRooms: inv.total_rooms,
        reservedRooms: inv.reserved_rooms,
        blockedRooms: inv.blocked_rooms,
        availableRooms: Math.max(0, inv.total_rooms - inv.reserved_rooms - inv.blocked_rooms),
        priceCents: inv.price_cents,
        stopSell: inv.stop_sell === 1,
        minStayNights: inv.min_stay_nights,
      };
    }),
  }));

  return { property, dates, rooms: matrix };
}

export interface UpdateInventoryInput {
  roomTypeId: string;
  stayDate: string;
  priceCents?: number;
  blockedRooms?: number;
  stopSell?: boolean;
  minStayNights?: number;
}

export function updateInventoryDay(db: AppDatabase, input: UpdateInventoryInput) {
  if (!isValidIsoDate(input.stayDate)) {
    throw AppError.badRequest('INVALID_DATE', 'stayDate must be YYYY-MM-DD.');
  }

  const tx = db.transaction(() => {
    const roomType = db.prepare('SELECT * FROM room_types WHERE id = ?').get(input.roomTypeId) as
      | RoomTypeRecord
      | undefined;
    if (!roomType) {
      throw AppError.notFound('ROOM_TYPE_NOT_FOUND', 'Room type not found.');
    }

    const current = ensureInventoryRow(db, roomType, input.stayDate);
    const nextPrice = input.priceCents ?? current.price_cents;
    const nextBlocked = input.blockedRooms ?? current.blocked_rooms;
    const nextStopSell = input.stopSell !== undefined ? (input.stopSell ? 1 : 0) : current.stop_sell;
    const nextMinStay = input.minStayNights ?? current.min_stay_nights;

    if (nextBlocked < 0 || nextBlocked + current.reserved_rooms > current.total_rooms) {
      throw AppError.unprocessable(
        'INVALID_BLOCKED_COUNT',
        `Cannot block ${nextBlocked} rooms: ${current.reserved_rooms} of ${current.total_rooms} are already reserved.`
      );
    }

    db.prepare(`
      UPDATE room_inventory
      SET price_cents = ?, blocked_rooms = ?, stop_sell = ?, min_stay_nights = ?
      WHERE room_type_id = ? AND stay_date = ?
    `).run(nextPrice, nextBlocked, nextStopSell, nextMinStay, roomType.id, input.stayDate);

    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
      VALUES ('inventory', ?, 'INVENTORY_UPDATED', 'extranet', ?, ?)
    `).run(
      `${roomType.id}:${input.stayDate}`,
      JSON.stringify({
        priceCents: nextPrice,
        blockedRooms: nextBlocked,
        stopSell: nextStopSell === 1,
        minStayNights: nextMinStay,
      }),
      nowIso
    );

    const updated = ensureInventoryRow(db, roomType, input.stayDate);
    return {
      roomTypeId: updated.room_type_id,
      date: updated.stay_date,
      totalRooms: updated.total_rooms,
      reservedRooms: updated.reserved_rooms,
      blockedRooms: updated.blocked_rooms,
      availableRooms: Math.max(0, updated.total_rooms - updated.reserved_rooms - updated.blocked_rooms),
      priceCents: updated.price_cents,
      stopSell: updated.stop_sell === 1,
      minStayNights: updated.min_stay_nights,
    };
  });

  return tx.immediate();
}

export function listAuditLogs(db: AppDatabase, limit = 50) {
  const rows = db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?')
    .all(limit) as any[];

  console.log('Fetched audit logs count:', rows.length);

  return rows.map((r: any) => {
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(r.details_json) as Record<string, unknown>;
    } catch {}
    return {
      id: r.id,
      entityType: r.entity_type,
      entityId: r.entity_id,
      action: r.action,
      actor: r.actor,
      details,
      createdAt: r.created_at,
    };
  });
}
