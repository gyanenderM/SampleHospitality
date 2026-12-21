import type {
  AuditLogItem,
  Destination,
  ExtranetOverview,
  InventoryCalendarResponse,
  InventoryDay,
  PriceQuote,
  PromoOffer,
  PropertyDetailResponse,
  PropertySearchItem,
  Reservation,
  ReservationLookupResponse,
} from '../types/hospitality';

const API_BASE = '/api/v1';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const payload = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string };
  };

  if (!res.ok) {
    throw new ApiError(
      res.status,
      payload.error?.code ?? 'API_ERROR',
      payload.error?.message ?? `Request failed with status ${res.status}`
    );
  }
  return payload as T;
}

export const api = {
  getDestinations: () => request<{ destinations: Destination[] }>('/destinations'),

  getPromos: () => request<{ promos: PromoOffer[] }>('/promos'),

  searchProperties: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== '' && val !== false) {
        qs.set(key, String(val));
      }
    });
    return request<{
      criteria: {
        checkIn: string;
        checkOut: string;
        nights: number;
        adults: number;
        children: number;
        rooms: number;
        destination: string;
      };
      total: number;
      properties: PropertySearchItem[];
    }>(`/properties?${qs.toString()}`);
  },

  getPropertyDetail: (
    idOrSlug: string,
    params: { checkIn: string; checkOut: string; adults: number; children: number; rooms: number }
  ) => {
    const qs = new URLSearchParams({
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      adults: String(params.adults),
      children: String(params.children),
      rooms: String(params.rooms),
    });
    return request<PropertyDetailResponse>(`/properties/${encodeURIComponent(idOrSlug)}?${qs.toString()}`);
  },

  submitReview: (
    propertyId: string,
    body: {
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
  ) =>
    request<{ id: string; overallScore: number; updatedPropertyScore: number; updatedReviewCount: number }>(
      `/properties/${encodeURIComponent(propertyId)}/reviews`,
      { method: 'POST', body: JSON.stringify(body) }
    ),

  getQuote: (body: {
    roomTypeId: string;
    ratePlanId: string;
    checkIn: string;
    checkOut: string;
    rooms: number;
    adults?: number;
    children?: number;
    promoCode?: string | null;
  }) => request<{ quote: PriceQuote }>('/quotes', { method: 'POST', body: JSON.stringify(body) }),

  createReservation: (
    body: {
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
      bookingForOther: boolean;
      estimatedArrivalTime: string;
      specialRequests: string;
      paymentMethod: 'pay_at_property' | 'demo_card_hold';
      promoCode?: string | null;
      cardNumber?: string;
      cardExpiry?: string;
      cardCvv?: string;
    },
    idempotencyKey: string
  ) =>
    request<{ reservation: Reservation; idempotentReplay: boolean }>('/reservations', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    }),

  lookupReservation: (confirmationCode: string, pin?: string, email?: string) => {
    const qs = new URLSearchParams({ confirmationCode });
    if (pin) qs.set('pin', pin);
    if (email) qs.set('email', email);
    return request<ReservationLookupResponse>(`/reservations/lookup?${qs.toString()}`);
  },

  modifyReservation: (
    code: string,
    body: {
      pinCode: string;
      checkIn?: string;
      checkOut?: string;
      rooms?: number;
      adults?: number;
      children?: number;
      estimatedArrivalTime?: string;
      specialRequests?: string;
    }
  ) =>
    request<{ reservation: Reservation; priceDeltaCents: number }>(`/reservations/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  cancelReservation: (code: string, body: { pinCode: string; reason?: string }) =>
    request<{ reservation: Reservation; refundCents: number }>(`/reservations/${encodeURIComponent(code)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Extranet APIs
  getExtranetProperties: () =>
    request<{ properties: Array<{ id: string; name: string; city: string; country: string; starRating: number }> }>(
      '/extranet/properties'
    ),

  getExtranetOverview: (propertyId?: string) =>
    request<ExtranetOverview>(
      `/extranet/overview${propertyId && propertyId !== 'ALL' ? `?propertyId=${encodeURIComponent(propertyId)}` : ''}`
    ),

  getExtranetReservations: (params: { propertyId?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params.propertyId && params.propertyId !== 'ALL') qs.set('propertyId', params.propertyId);
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    return request<{ reservations: Reservation[] }>(`/extranet/reservations?${qs.toString()}`);
  },

  transitionReservationStatus: (
    code: string,
    status: 'CHECKED_IN' | 'CHECKED_OUT' | 'NO_SHOW' | 'CANCELLED',
    reason?: string
  ) =>
    request<{ reservation: Reservation }>(`/extranet/reservations/${encodeURIComponent(code)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    }),

  getInventoryCalendar: (propertyId: string, startDate?: string, days = 10) => {
    const qs = new URLSearchParams({ propertyId, days: String(days) });
    if (startDate) qs.set('startDate', startDate);
    return request<InventoryCalendarResponse>(`/extranet/inventory?${qs.toString()}`);
  },

  updateInventoryDay: (body: {
    roomTypeId: string;
    stayDate: string;
    priceCents?: number;
    blockedRooms?: number;
    stopSell?: boolean;
    minStayNights?: number;
  }) =>
    request<{ inventory: InventoryDay }>('/extranet/inventory', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  getAuditLogs: (limit = 30) => request<{ logs: AuditLogItem[] }>(`/extranet/audit-logs?limit=${limit}`),
};
