const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

export function todayUtcIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function enumerateStayDates(checkIn: string, checkOut: string): string[] {
  const dates: string[] = [];
  let current = checkIn;
  let guard = 0;
  while (current < checkOut && guard < 366) {
    dates.push(current);
    current = addDays(current, 1);
    guard += 1;
  }
  return dates;
}

export function diffNights(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00.000Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00.000Z`).getTime();
  return Math.round((end - start) / 86_400_000);
}

export function isWeekendNight(isoDate: string): boolean {
  const day = new Date(`${isoDate}T00:00:00.000Z`).getUTCDay();
  return day === 5 || day === 6; // Friday or Saturday nights
}

export function computeFreeCancellationUntil(
  checkIn: string,
  checkInFrom: string,
  freeCancellationHours: number,
  isRefundable: boolean
): string | null {
  if (!isRefundable) return null;
  const [hh, mm] = checkInFrom.split(':').map((v) => Number.parseInt(v, 10));
  const checkInDate = new Date(`${checkIn}T00:00:00.000Z`);
  checkInDate.setUTCHours(Number.isFinite(hh) ? hh : 15, Number.isFinite(mm) ? mm : 0, 0, 0);
  checkInDate.setUTCHours(checkInDate.getUTCHours() - freeCancellationHours);
  return checkInDate.toISOString();
}
