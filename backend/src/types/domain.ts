export type PropertyType = 'hotel' | 'resort' | 'apartment' | 'villa' | 'boutique';
export type MealPlan = 'room_only' | 'breakfast_included' | 'half_board';
export type PaymentMethod = 'pay_at_property' | 'demo_card_hold';
export type PaymentStatus = 'pending' | 'authorized' | 'paid' | 'refunded' | 'partially_refunded' | 'voided';
export type ReservationStatus = 'CONFIRMED' | 'MODIFIED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED' | 'NO_SHOW';

export interface PropertyRecord {
  id: string;
  slug: string;
  name: string;
  property_type: PropertyType;
  star_rating: number;
  city: string;
  country: string;
  address: string;
  neighborhood: string;
  latitude: number;
  longitude: number;
  short_description: string;
  description: string;
  cover_image: string;
  gallery_json: string;
  amenities_json: string;
  check_in_from: string;
  check_in_until: string;
  check_out_until: string;
  children_policy: string;
  pets_policy: string;
  review_score: number;
  review_count: number;
  distance_center_km: number;
  is_featured: number;
  created_at: string;
}

export interface RoomTypeRecord {
  id: string;
  property_id: string;
  name: string;
  description: string;
  bed_configuration: string;
  size_sqm: number;
  max_adults: number;
  max_children: number;
  total_inventory: number;
  base_rate_cents: number;
  amenities_json: string;
  image_url: string;
  is_smoking_allowed: number;
  view_type: string;
}

export interface RatePlanRecord {
  id: string;
  room_type_id: string;
  code: string;
  name: string;
  description: string;
  meal_plan: MealPlan;
  price_multiplier: number;
  fixed_addon_cents: number;
  is_refundable: number;
  free_cancellation_hours: number;
  prepayment_required: number;
  pay_at_property_allowed: number;
}

export interface RoomInventoryRecord {
  room_type_id: string;
  stay_date: string;
  total_rooms: number;
  reserved_rooms: number;
  blocked_rooms: number;
  price_cents: number;
  stop_sell: number;
  min_stay_nights: number;
}

export interface PromoCodeRecord {
  code: string;
  description: string;
  discount_percent: number;
  max_discount_cents: number;
  min_nights: number;
  min_subtotal_cents: number;
  valid_from: string;
  valid_until: string;
  max_uses: number;
  used_count: number;
  is_active: number;
}

export interface NightlyRateBreakdown {
  date: string;
  baseNightlyCents: number;
  ratePlanNightlyCents: number;
}

export interface PriceQuote {
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: number;
  nightlyRates: NightlyRateBreakdown[];
  roomSubtotalCents: number;
  promoCode: string | null;
  promoDiscountCents: number;
  taxableSubtotalCents: number;
  taxesCents: number;
  cityFeeCents: number;
  totalCents: number;
  currency: 'USD';
  freeCancellationUntil: string | null;
  isRefundable: boolean;
  availableRooms: number;
}

export interface ReservationRecord {
  id: string;
  confirmation_code: string;
  pin_code: string;
  idempotency_key: string | null;
  property_id: string;
  room_type_id: string;
  rate_plan_id: string;
  property_name: string;
  room_type_name: string;
  rate_plan_name: string;
  meal_plan: MealPlan;
  is_refundable: number;
  free_cancellation_until: string | null;
  cancellation_policy_snapshot: string;
  check_in: string;
  check_out: string;
  nights: number;
  rooms: number;
  adults: number;
  children: number;
  guest_full_name: string;
  guest_email: string;
  guest_phone: string;
  booking_for_other: number;
  estimated_arrival_time: string;
  special_requests: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_reference: string;
  promo_code: string | null;
  room_subtotal_cents: number;
  discount_cents: number;
  taxes_cents: number;
  city_fee_cents: number;
  total_cents: number;
  refund_cents: number;
  currency: string;
  nightly_breakdown_json: string;
  status: ReservationStatus;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReviewRecord {
  id: string;
  property_id: string;
  reservation_id: string | null;
  guest_name: string;
  guest_country: string;
  traveler_type: string;
  score_cleanliness: number;
  score_comfort: number;
  score_location: number;
  score_staff: number;
  score_value: number;
  overall_score: number;
  title: string;
  comment: string;
  created_at: string;
}

export interface AuditLogRecord {
  id: number;
  entity_type: string;
  entity_id: string;
  action: string;
  actor: string;
  details_json: string;
  created_at: string;
}

export interface AppErrorOptions {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}
