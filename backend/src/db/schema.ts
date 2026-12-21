export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  property_type TEXT NOT NULL CHECK (property_type IN ('hotel', 'resort', 'apartment', 'villa', 'boutique')),
  star_rating INTEGER NOT NULL CHECK (star_rating BETWEEN 1 AND 5),
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  address TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  short_description TEXT NOT NULL,
  description TEXT NOT NULL,
  cover_image TEXT NOT NULL,
  gallery_json TEXT NOT NULL,
  amenities_json TEXT NOT NULL,
  check_in_from TEXT NOT NULL DEFAULT '15:00',
  check_in_until TEXT NOT NULL DEFAULT '23:00',
  check_out_until TEXT NOT NULL DEFAULT '11:00',
  children_policy TEXT NOT NULL DEFAULT 'Children of all ages are welcome.',
  pets_policy TEXT NOT NULL DEFAULT 'Pets are not allowed.',
  review_score REAL NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  distance_center_km REAL NOT NULL DEFAULT 1.0,
  is_featured INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_types (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  bed_configuration TEXT NOT NULL,
  size_sqm INTEGER NOT NULL CHECK (size_sqm > 0),
  max_adults INTEGER NOT NULL CHECK (max_adults > 0),
  max_children INTEGER NOT NULL DEFAULT 0 CHECK (max_children >= 0),
  total_inventory INTEGER NOT NULL CHECK (total_inventory > 0),
  base_rate_cents INTEGER NOT NULL CHECK (base_rate_cents > 0),
  amenities_json TEXT NOT NULL,
  image_url TEXT NOT NULL,
  is_smoking_allowed INTEGER NOT NULL DEFAULT 0,
  view_type TEXT NOT NULL DEFAULT 'City view',
  FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_room_types_property ON room_types(property_id);

CREATE TABLE IF NOT EXISTS rate_plans (
  id TEXT PRIMARY KEY,
  room_type_id TEXT NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  meal_plan TEXT NOT NULL CHECK (meal_plan IN ('room_only', 'breakfast_included', 'half_board')),
  price_multiplier REAL NOT NULL DEFAULT 1.0 CHECK (price_multiplier > 0),
  fixed_addon_cents INTEGER NOT NULL DEFAULT 0 CHECK (fixed_addon_cents >= 0),
  is_refundable INTEGER NOT NULL DEFAULT 1,
  free_cancellation_hours INTEGER NOT NULL DEFAULT 48,
  prepayment_required INTEGER NOT NULL DEFAULT 0,
  pay_at_property_allowed INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (room_type_id) REFERENCES room_types(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rate_plans_room_type ON rate_plans(room_type_id);

CREATE TABLE IF NOT EXISTS room_inventory (
  room_type_id TEXT NOT NULL,
  stay_date TEXT NOT NULL,
  total_rooms INTEGER NOT NULL CHECK (total_rooms >= 0),
  reserved_rooms INTEGER NOT NULL DEFAULT 0 CHECK (reserved_rooms >= 0),
  blocked_rooms INTEGER NOT NULL DEFAULT 0 CHECK (blocked_rooms >= 0),
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  stop_sell INTEGER NOT NULL DEFAULT 0,
  min_stay_nights INTEGER NOT NULL DEFAULT 1 CHECK (min_stay_nights >= 1),
  PRIMARY KEY (room_type_id, stay_date),
  CHECK (reserved_rooms + blocked_rooms <= total_rooms),
  FOREIGN KEY (room_type_id) REFERENCES room_types(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_room_inventory_date ON room_inventory(stay_date);

CREATE TABLE IF NOT EXISTS promo_codes (
  code TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 80),
  max_discount_cents INTEGER NOT NULL CHECK (max_discount_cents >= 0),
  min_nights INTEGER NOT NULL DEFAULT 1,
  min_subtotal_cents INTEGER NOT NULL DEFAULT 0,
  valid_from TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 1000,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  confirmation_code TEXT NOT NULL UNIQUE,
  pin_code TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  property_id TEXT NOT NULL,
  room_type_id TEXT NOT NULL,
  rate_plan_id TEXT NOT NULL,
  property_name TEXT NOT NULL,
  room_type_name TEXT NOT NULL,
  rate_plan_name TEXT NOT NULL,
  meal_plan TEXT NOT NULL,
  is_refundable INTEGER NOT NULL,
  free_cancellation_until TEXT,
  cancellation_policy_snapshot TEXT NOT NULL,
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  nights INTEGER NOT NULL CHECK (nights > 0),
  rooms INTEGER NOT NULL CHECK (rooms > 0),
  adults INTEGER NOT NULL CHECK (adults > 0),
  children INTEGER NOT NULL DEFAULT 0 CHECK (children >= 0),
  guest_full_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  guest_phone TEXT NOT NULL,
  booking_for_other INTEGER NOT NULL DEFAULT 0,
  estimated_arrival_time TEXT NOT NULL DEFAULT '15:00 - 16:00',
  special_requests TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL CHECK (payment_method IN ('pay_at_property', 'demo_card_hold')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'authorized', 'paid', 'refunded', 'partially_refunded', 'voided')),
  payment_reference TEXT NOT NULL,
  promo_code TEXT,
  room_subtotal_cents INTEGER NOT NULL,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  taxes_cents INTEGER NOT NULL,
  city_fee_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  refund_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  nightly_breakdown_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('CONFIRMED', 'MODIFIED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW')),
  cancellation_reason TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (property_id) REFERENCES properties(id),
  FOREIGN KEY (room_type_id) REFERENCES room_types(id),
  FOREIGN KEY (rate_plan_id) REFERENCES rate_plans(id)
);

CREATE INDEX IF NOT EXISTS idx_reservations_property_status ON reservations(property_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_dates ON reservations(check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_reservations_email ON reservations(guest_email);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL,
  reservation_id TEXT UNIQUE,
  guest_name TEXT NOT NULL,
  guest_country TEXT NOT NULL,
  traveler_type TEXT NOT NULL,
  score_cleanliness REAL NOT NULL CHECK (score_cleanliness BETWEEN 1 AND 10),
  score_comfort REAL NOT NULL CHECK (score_comfort BETWEEN 1 AND 10),
  score_location REAL NOT NULL CHECK (score_location BETWEEN 1 AND 10),
  score_staff REAL NOT NULL CHECK (score_staff BETWEEN 1 AND 10),
  score_value REAL NOT NULL CHECK (score_value BETWEEN 1 AND 10),
  overall_score REAL NOT NULL CHECK (overall_score BETWEEN 1 AND 10),
  title TEXT NOT NULL,
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_reviews_property ON reviews(property_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  details_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
`;
