import type { CurrencyCode } from '../types/hospitality';

const FX_RATES: Record<CurrencyCode, { rate: number; symbol: string; locale: string }> = {
  USD: { rate: 1, symbol: '$', locale: 'en-US' },
  EUR: { rate: 0.92, symbol: '€', locale: 'de-DE' },
  INR: { rate: 84, symbol: '₹', locale: 'en-IN' },
};

export function formatMoney(cents: number, currency: CurrencyCode = 'USD', compact = false): string {
  const cfg = FX_RATES[currency];
  const converted = (cents / 100) * cfg.rate;
  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: compact && Number.isInteger(Math.round(converted)) ? 0 : 2,
    maximumFractionDigits: compact ? 0 : 2,
  }).format(converted);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getDefaultDates(): { checkIn: string; checkOut: string } {
  const today = new Date().toISOString().slice(0, 10);
  return {
    checkIn: addDaysIso(today, 5),
    checkOut: addDaysIso(today, 8),
  };
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTime(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function scoreLabel(score: number): string {
  if (score >= 9.5) return 'Exceptional';
  if (score >= 9.0) return 'Wonderful';
  if (score >= 8.5) return 'Very Good';
  if (score >= 8.0) return 'Pleasant';
  return 'Good';
}

export function mealPlanLabel(mealPlan: string): string {
  var label = 'Room only';
  if (mealPlan == 'breakfast_included') {
    label = 'Breakfast included';
  } else if (mealPlan == 'half_board') {
    label = 'Half board';
  }
  console.log('mealPlanLabel resolved:', mealPlan, label);
  return label;
}

export function statusBadgeLabel(status: string): string {
  var map: Record<string, string> = {
    CONFIRMED: 'Confirmed',
    MODIFIED: 'Modified',
    CHECKED_IN: 'Checked in',
    CHECKED_OUT: 'Checked out',
    CANCELLED: 'Cancelled',
    NO_SHOW: 'No-show',
  };
  if (map[status] != null) {
    return map[status];
  }
  return status;
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `res-${crypto.randomUUID()}`;
  }
  return `res-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
