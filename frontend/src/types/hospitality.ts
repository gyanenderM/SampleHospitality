export interface Destination {
  city: string;
  country: string;
  propertyCount: number;
  image: string;
}

export interface PropertySummary {
  id: string;
  slug: string;
  name: string;
  propertyType: 'hotel' | 'resort' | 'apartment' | 'villa' | 'boutique';
  starRating: number;
  city: string;
  country: string;
  address: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  shortDescription: string;
  description: string;
  coverImage: string;
  gallery: string[];
  amenities: string[];
  checkInFrom: string;
  checkInUntil: string;
  checkOutUntil: string;
  childrenPolicy: string;
  petsPolicy: string;
  reviewScore: number;
  reviewCount: number;
  distanceCenterKm: number;
  isFeatured: boolean;
}

export interface PropertySearchItem extends PropertySummary {
  nights: number;
  roomsRequested: number;
  startingNightlyCents: number;
  startingSubtotalCents: number;
  bestRoomName: string;
  bestBedConfig: string;
  bestRatePlanName: string;
  roomsRemaining: number;
  hasFreeCancellation: boolean;
  hasBreakfastIncluded: boolean;
}

export interface NightlyRate {
  date: string;
  baseNightlyCents: number;
  ratePlanNightlyCents: number;
}

export interface RatePlanOffer {
  id: string;
  code: string;
  name: string;
  description: string;
  mealPlan: 'room_only' | 'breakfast_included' | 'half_board';
  isRefundable: boolean;
  freeCancellationHours: number;
  freeCancellationUntil: string | null;
  prepaymentRequired: boolean;
  payAtPropertyAllowed: boolean;
  nightlyAverageCents: number;
  roomSubtotalCents: number;
  nightlyRates: NightlyRate[];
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
  ratePlans: RatePlanOffer[];
}

export interface ReviewItem {
  id: string;
  guestName: string;
  guestCountry: string;
  travelerType: string;
  cleanliness: number;
  comfort: number;
  location: number;
  staff: number;
  value: number;
  overallScore: number;
  title: string;
  comment: string;
  createdAt: string;
}

export interface PropertyDetailResponse {
  property: PropertySummary;
  searchCriteria: {
    checkIn: string;
    checkOut: string;
    nights: number;
    adults: number;
    children: number;
    rooms: number;
  };
  rooms: RoomOffer[];
  reviewBreakdown: {
    cleanliness: number;
    comfort: number;
    location: number;
    staff: number;
    value: number;
  };
  reviews: ReviewItem[];
}

export interface PriceQuote {
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  nightlyRates: NightlyRate[];
  roomSubtotalCents: number;
  promoCode: string | null;
  promoDiscountCents: number;
  taxableSubtotalCents: number;
  taxesCents: number;
  cityFeeCents: number;
  totalCents: number;
  currency: string;
  freeCancellationUntil: string | null;
  isRefundable: boolean;
  availableRooms: number;
}

export interface PromoOffer {
  code: string;
  description: string;
  discountPercent: number;
  maxDiscountCents: number;
  minNights: number;
  minSubtotalCents: number;
}

export interface Reservation {
  id: string;
  confirmationCode: string;
  pinCode: string;
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  propertyName: string;
  roomTypeName: string;
  ratePlanName: string;
  mealPlan: string;
  isRefundable: boolean;
  freeCancellationUntil: string | null;
  cancellationPolicySnapshot: string;
  checkIn: string;
  checkOut: string;
  nights: number;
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
  paymentStatus: string;
  paymentReference: string;
  promoCode: string | null;
  roomSubtotalCents: number;
  discountCents: number;
  taxesCents: number;
  cityFeeCents: number;
  totalCents: number;
  refundCents: number;
  currency: string;
  nightlyBreakdown: NightlyRate[];
  status: 'CONFIRMED' | 'MODIFIED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'NO_SHOW';
  cancellationReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReservationLookupResponse {
  reservation: Reservation;
  cancellationEligibility: {
    canCancel: boolean;
    isFreeCancellationEligible: boolean;
    estimatedRefundCents: number;
  };
}

export interface ExtranetOverview {
  today: string;
  activeReservations: number;
  confirmedRevenueCents: number;
  arrivalsToday: number;
  departuresToday: number;
  occupancyRateNext14Days: number;
  totalRoomNightsNext14Days: number;
  reservedRoomNightsNext14Days: number;
  blockedRoomNightsNext14Days: number;
}

export interface InventoryDay {
  date: string;
  totalRooms: number;
  reservedRooms: number;
  blockedRooms: number;
  availableRooms: number;
  priceCents: number;
  stopSell: boolean;
  minStayNights: number;
}

export interface InventoryCalendarResponse {
  property: { id: string; name: string; city: string; country: string };
  dates: string[];
  rooms: Array<{
    roomTypeId: string;
    roomTypeName: string;
    totalInventory: number;
    baseRateCents: number;
    days: InventoryDay[];
  }>;
}

export interface AuditLogItem {
  id: number;
  entityType: string;
  entityId: string;
  action: string;
  actor: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export type CurrencyCode = 'USD' | 'EUR' | 'INR';
