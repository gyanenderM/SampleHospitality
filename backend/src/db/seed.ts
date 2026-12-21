import type { AppDatabase } from './database.js';
import { addDays, isWeekendNight, todayUtcIso, computeFreeCancellationUntil } from '../utils/dates.js';

interface SeedProperty {
  id: string;
  slug: string;
  name: string;
  property_type: 'hotel' | 'resort' | 'apartment' | 'villa' | 'boutique';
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
  gallery: string[];
  amenities: string[];
  check_in_from: string;
  check_in_until: string;
  check_out_until: string;
  children_policy: string;
  pets_policy: string;
  distance_center_km: number;
  is_featured: number;
  rooms: Array<{
    id: string;
    name: string;
    description: string;
    bed_configuration: string;
    size_sqm: number;
    max_adults: number;
    max_children: number;
    total_inventory: number;
    base_rate_cents: number;
    amenities: string[];
    image_url: string;
    view_type: string;
  }>;
  reviews: Array<{
    id: string;
    guest_name: string;
    guest_country: string;
    traveler_type: string;
    cleanliness: number;
    comfort: number;
    location: number;
    staff: number;
    value: number;
    title: string;
    comment: string;
    daysAgo: number;
  }>;
}

const SEED_PROPERTIES: SeedProperty[] = [
  {
    id: 'prop_azure_cliff',
    slug: 'azure-cliff-resort-amalfi',
    name: 'The Azure Cliff Resort',
    property_type: 'resort',
    star_rating: 5,
    city: 'Amalfi',
    country: 'Italy',
    address: 'Via Panoramica 42, 84011 Amalfi SA',
    neighborhood: 'Cliffside Promenade',
    latitude: 40.634,
    longitude: 14.6027,
    short_description: 'Limestone clifftop sanctuary with an oceanfront infinity pool and private sea terraces.',
    description:
      'Perched directly above the Tyrrhenian Sea, The Azure Cliff Resort pairs sunlit Mediterranean limestone architecture with unhurried coastal hospitality. Guests enjoy a heated saltwater infinity pool, seasonal coastal dining, sunrise yoga terraces, and direct shuttle access to Amalfi Harbor.',
    cover_image: '/images/hero-resort.jpg',
    gallery: ['/images/hero-resort.jpg', '/images/hotel-coastal.jpg', '/images/room-suite.jpg', '/images/room-king.jpg'],
    amenities: ['Free Wi-Fi', 'Infinity Pool', 'Spa', 'Breakfast Available', 'Airport Shuttle', 'Parking', 'Sea View Terrace', 'Concierge'],
    check_in_from: '15:00',
    check_in_until: '23:00',
    check_out_until: '11:00',
    children_policy: 'Children aged 6 and above are welcome.',
    pets_policy: 'Small pets welcome on request ($40/stay).',
    distance_center_km: 1.4,
    is_featured: 1,
    rooms: [
      {
        id: 'room_azure_king',
        name: 'Sea Terrace Deluxe King',
        description: 'Bright limestone room opening onto a shaded private terrace overlooking the sea.',
        bed_configuration: '1 extra-large king bed',
        size_sqm: 38,
        max_adults: 2,
        max_children: 1,
        total_inventory: 6,
        base_rate_cents: 34000,
        amenities: ['Private Balcony', 'Espresso Machine', 'Rain Shower', 'Air Conditioning', 'Free Wi-Fi', 'Smart TV'],
        image_url: '/images/room-king.jpg',
        view_type: 'Ocean view',
      },
      {
        id: 'room_azure_twin',
        name: 'Olive Garden Twin Room',
        description: 'Serene twin room framed by olive trees and coastal garden breezes.',
        bed_configuration: '2 single twin beds',
        size_sqm: 32,
        max_adults: 2,
        max_children: 1,
        total_inventory: 5,
        base_rate_cents: 29000,
        amenities: ['Garden Patio', 'Walk-in Shower', 'Air Conditioning', 'Mini Fridge', 'Free Wi-Fi'],
        image_url: '/images/room-twin.jpg',
        view_type: 'Garden view',
      },
      {
        id: 'room_azure_suite',
        name: 'Panoramic Infinity Suite',
        description: 'Separate timber-screened living lounge, travertine bath, and sweeping sunset views.',
        bed_configuration: '1 king bed + 1 sofa bed',
        size_sqm: 64,
        max_adults: 3,
        max_children: 2,
        total_inventory: 3,
        base_rate_cents: 56000,
        amenities: ['Living Area', 'Soaking Tub', 'Panoramic Terrace', 'Priority Late Checkout', 'Espresso Machine', 'Free Wi-Fi'],
        image_url: '/images/room-suite.jpg',
        view_type: 'Panoramic sea view',
      },
    ],
    reviews: [
      {
        id: 'rev_azure_1',
        guest_name: 'Elena Rostova',
        guest_country: 'United Kingdom',
        traveler_type: 'Couple',
        cleanliness: 9.8,
        comfort: 9.5,
        location: 9.7,
        staff: 9.8,
        value: 9.0,
        title: 'Unforgettable twilight views and serene pool',
        comment: 'The architecture feels calm and intentional. Breakfast overlooking the sea was the highlight of our week, and the shuttle down to the harbor ran right on time.',
        daysAgo: 9,
      },
      {
        id: 'rev_azure_2',
        guest_name: 'Marcus Lindholm',
        guest_country: 'Sweden',
        traveler_type: 'Solo traveler',
        cleanliness: 9.4,
        comfort: 9.2,
        location: 9.5,
        staff: 9.6,
        value: 8.8,
        title: 'Spotless rooms and remarkably attentive team',
        comment: 'Checked in smoothly in under five minutes. The Deluxe King terrace gets incredible morning light and complete quiet at night.',
        daysAgo: 21,
      },
    ],
  },
  {
    id: 'prop_grand_marina',
    slug: 'grand-marina-waterfront-singapore',
    name: 'Grand Marina Waterfront Hotel',
    property_type: 'hotel',
    star_rating: 5,
    city: 'Singapore',
    country: 'Singapore',
    address: '18 Marina Promenade, Singapore 018980',
    neighborhood: 'Marina Bay',
    latitude: 1.2834,
    longitude: 103.8607,
    short_description: 'Contemporary sandstone and glass flagship hotel along the waterfront promenade.',
    description:
      'Designed for business and leisure travelers alike, Grand Marina Waterfront Hotel sits steps from financial towers, museums, and harbor dining. Expect whisper-quiet soundproofed suites, a 25-meter rooftop lap pool, executive club lounges, and high-speed fiber connectivity throughout.',
    cover_image: '/images/hotel-marina.jpg',
    gallery: ['/images/hotel-marina.jpg', '/images/room-suite.jpg', '/images/room-king.jpg', '/images/room-twin.jpg'],
    amenities: ['Free Wi-Fi', 'Infinity Pool', 'Gym', 'Breakfast Available', 'Airport Shuttle', 'Parking', 'Business Center', 'Concierge'],
    check_in_from: '14:00',
    check_in_until: '23:59',
    check_out_until: '12:00',
    children_policy: 'Children of all ages are welcome. Cribs available free of charge.',
    pets_policy: 'Pets are not allowed.',
    distance_center_km: 0.6,
    is_featured: 1,
    rooms: [
      {
        id: 'room_marina_king',
        name: 'Harbor Premier King',
        description: 'Oak-paneled sanctuary with floor-to-ceiling harbor light and ergonomic work nook.',
        bed_configuration: '1 king bed',
        size_sqm: 40,
        max_adults: 2,
        max_children: 1,
        total_inventory: 8,
        base_rate_cents: 28500,
        amenities: ['Harbor View', 'Dedicated Desk', 'Rain Shower', 'Blackout Curtains', 'Free Wi-Fi', 'Air Conditioning'],
        image_url: '/images/room-king.jpg',
        view_type: 'Harbor view',
      },
      {
        id: 'room_marina_twin',
        name: 'Promenade Deluxe Twin',
        description: 'Two generous twin beds overlooking the landscaped courtyard gardens.',
        bed_configuration: '2 single twin beds',
        size_sqm: 36,
        max_adults: 2,
        max_children: 1,
        total_inventory: 6,
        base_rate_cents: 26000,
        amenities: ['Courtyard View', 'Walk-in Shower', 'Air Conditioning', 'Mini Bar', 'Free Wi-Fi'],
        image_url: '/images/room-twin.jpg',
        view_type: 'Courtyard view',
      },
      {
        id: 'room_marina_suite',
        name: 'Marina Executive Suite',
        description: 'Expansive corner suite with separate living parlor and travertine marble bath.',
        bed_configuration: '1 king bed + 1 sofa bed',
        size_sqm: 68,
        max_adults: 3,
        max_children: 2,
        total_inventory: 4,
        base_rate_cents: 47000,
        amenities: ['Executive Lounge Access', 'Living Room', 'Free Breakfast', 'Soaking Tub', 'Free Wi-Fi'],
        image_url: '/images/room-suite.jpg',
        view_type: 'Bay view',
      },
    ],
    reviews: [
      {
        id: 'rev_marina_1',
        guest_name: 'Priya Nair',
        guest_country: 'India',
        traveler_type: 'Business traveler',
        cleanliness: 9.6,
        comfort: 9.5,
        location: 9.8,
        staff: 9.4,
        value: 9.0,
        title: 'Best waterfront location for work trips',
        comment: 'Walking distance to every meeting along Marina Bay. Wi-Fi was rock solid for video calls and the morning lap pool was peaceful even at 7 AM.',
        daysAgo: 5,
      },
      {
        id: 'rev_marina_2',
        guest_name: 'David Chen',
        guest_country: 'Australia',
        traveler_type: 'Family',
        cleanliness: 9.2,
        comfort: 9.4,
        location: 9.6,
        staff: 9.1,
        value: 8.7,
        title: 'Spacious corner suite and great dining',
        comment: 'The Marina Executive Suite comfortably accommodated our family of four. Staff arranged an airport transfer on short notice with zero fuss.',
        daysAgo: 17,
      },
    ],
  },
  {
    id: 'prop_alpine_lodge',
    slug: 'chalet-nordlicht-zermatt',
    name: 'Chalet Nordlicht & Spa',
    property_type: 'boutique',
    star_rating: 4,
    city: 'Zermatt',
    country: 'Switzerland',
    address: 'Bergweg 14, 3920 Zermatt',
    neighborhood: 'Pine Ridge',
    latitude: 46.0207,
    longitude: 7.7491,
    short_description: 'Warm timber and alpine stone chalet surrounded by misty pines and mountain trails.',
    description:
      'Tucked quietly above the village center, Chalet Nordlicht & Spa blends classic Valais timber craft with contemporary alpine calm. Warm up by the stone hearth after skiing or hiking, relax in the cedar sauna suite, and wake to crisp mountain peaks from your private balcony.',
    cover_image: '/images/hotel-alpine.jpg',
    gallery: ['/images/hotel-alpine.jpg', '/images/room-loft.jpg', '/images/room-king.jpg', '/images/room-twin.jpg'],
    amenities: ['Free Wi-Fi', 'Spa', 'Breakfast Available', 'Gym', 'Pet Friendly', 'Fireplace Lounge', 'Ski Storage'],
    check_in_from: '15:00',
    check_in_until: '22:00',
    check_out_until: '10:30',
    children_policy: 'Children of all ages are welcome.',
    pets_policy: 'Pets allowed on request ($30/night).',
    distance_center_km: 1.1,
    is_featured: 1,
    rooms: [
      {
        id: 'room_alpine_king',
        name: 'Alpine Timber King',
        description: 'Cozy oak-lined room with plush wool throws and tranquil pine forest views.',
        bed_configuration: '1 king bed',
        size_sqm: 34,
        max_adults: 2,
        max_children: 1,
        total_inventory: 5,
        base_rate_cents: 24500,
        amenities: ['Mountain Balcony', 'Heated Floors', 'Espresso Machine', 'Rain Shower', 'Free Wi-Fi'],
        image_url: '/images/room-king.jpg',
        view_type: 'Mountain view',
      },
      {
        id: 'room_alpine_twin',
        name: 'Forest Trail Twin',
        description: 'Bright twin room with natural linen drapes facing the quiet spruce woods.',
        bed_configuration: '2 single twin beds',
        size_sqm: 30,
        max_adults: 2,
        max_children: 0,
        total_inventory: 4,
        base_rate_cents: 21500,
        amenities: ['Forest View', 'Heated Floors', 'Tea Kettle', 'Free Wi-Fi'],
        image_url: '/images/room-twin.jpg',
        view_type: 'Forest view',
      },
      {
        id: 'room_alpine_loft',
        name: 'Nordlicht Family Mezzanine Loft',
        description: 'Vaulted double-height loft featuring a king bed, sleeping mezzanine, and dining nook.',
        bed_configuration: '1 king bed + 2 mezzanine beds',
        size_sqm: 58,
        max_adults: 4,
        max_children: 2,
        total_inventory: 2,
        base_rate_cents: 39500,
        amenities: ['Mezzanine Level', 'Dining Table', 'Heated Floors', 'Mountain View', 'Free Wi-Fi'],
        image_url: '/images/room-loft.jpg',
        view_type: 'Valley & peak view',
      },
    ],
    reviews: [
      {
        id: 'rev_alpine_1',
        guest_name: 'Hannah Weber',
        guest_country: 'Germany',
        traveler_type: 'Couple',
        cleanliness: 9.5,
        comfort: 9.6,
        location: 9.0,
        staff: 9.7,
        value: 9.2,
        title: 'Warm hospitality and serene sauna after hiking',
        comment: 'Feels like a private mountain home rather than a large resort. The fireside terrace at dusk is unforgettable and breakfast pastries were still warm.',
        daysAgo: 12,
      },
    ],
  },
  {
    id: 'prop_kyoto_garden',
    slug: 'kamo-garden-courtyard-kyoto',
    name: 'Kamo Garden Courtyard',
    property_type: 'boutique',
    star_rating: 5,
    city: 'Kyoto',
    country: 'Japan',
    address: '27 Higashiyama-ku, Kyoto 605-0082',
    neighborhood: 'Higashiyama',
    latitude: 35.0037,
    longitude: 135.7785,
    short_description: 'Minimalist cedar courtyard retreat encircling a tranquil moss and koi reflection pond.',
    description:
      'Steps from historic temple lanes yet completely hushed behind slatted cedar screens, Kamo Garden Courtyard celebrates natural materials and seasonal stillness. Each room opens directly to stepping-stone garden paths, complemented by artisanal morning tea service and a hinoki soaking bath.',
    cover_image: '/images/hotel-kyoto.jpg',
    gallery: ['/images/hotel-kyoto.jpg', '/images/room-twin.jpg', '/images/room-king.jpg', '/images/room-suite.jpg'],
    amenities: ['Free Wi-Fi', 'Spa', 'Breakfast Available', 'Garden Courtyard', 'Concierge', 'Parking'],
    check_in_from: '15:00',
    check_in_until: '22:00',
    check_out_until: '11:00',
    children_policy: 'Children aged 8 and above are welcome.',
    pets_policy: 'Pets are not allowed.',
    distance_center_km: 1.8,
    is_featured: 1,
    rooms: [
      {
        id: 'room_kyoto_twin',
        name: 'Moss Garden Veranda Twin',
        description: 'Peaceful timber twin room facing lush courtyard foliage and pond light.',
        bed_configuration: '2 wide twin beds',
        size_sqm: 35,
        max_adults: 2,
        max_children: 1,
        total_inventory: 5,
        base_rate_cents: 31000,
        amenities: ['Garden Veranda', 'Hinoki Tub', 'Matcha Tea Set', 'Free Wi-Fi', 'Air Conditioning'],
        image_url: '/images/room-twin.jpg',
        view_type: 'Garden pond view',
      },
      {
        id: 'room_kyoto_king',
        name: 'Cedar Sanctuary King',
        description: 'Minimalist king bedroom with soft diffused shoji light and warm oak joinery.',
        bed_configuration: '1 king bed',
        size_sqm: 38,
        max_adults: 2,
        max_children: 1,
        total_inventory: 4,
        base_rate_cents: 33500,
        amenities: ['Rain Shower', 'Deep Soaking Tub', 'Air Conditioning', 'Free Wi-Fi', 'Robes & Slippers'],
        image_url: '/images/room-king.jpg',
        view_type: 'Courtyard view',
      },
      {
        id: 'room_kyoto_suite',
        name: 'Pavilion Tea Suite',
        description: 'Corner suite with serene tatami-inspired lounge and private stone garden outlook.',
        bed_configuration: '1 king bed + 1 lounge daybed',
        size_sqm: 60,
        max_adults: 3,
        max_children: 1,
        total_inventory: 2,
        base_rate_cents: 52000,
        amenities: ['Private Lounge', 'Hinoki Bath', 'Seasonal Breakfast', 'Concierge Desk', 'Free Wi-Fi'],
        image_url: '/images/room-suite.jpg',
        view_type: 'Private garden view',
      },
    ],
    reviews: [
      {
        id: 'rev_kyoto_1',
        guest_name: 'Kenji Takahashi',
        guest_country: 'Japan',
        traveler_type: 'Couple',
        cleanliness: 9.9,
        comfort: 9.6,
        location: 9.5,
        staff: 9.8,
        value: 9.1,
        title: 'Extraordinary calm right in Higashiyama',
        comment: 'Waking up to the soft sound of the courtyard water basin was restorative beyond words. Every detail in the room feels thoughtfully crafted.',
        daysAgo: 14,
      },
    ],
  },
  {
    id: 'prop_surya_haveli',
    slug: 'surya-haveli-heritage-udaipur',
    name: 'Surya Haveli Heritage Palace',
    property_type: 'hotel',
    star_rating: 5,
    city: 'Udaipur',
    country: 'India',
    address: 'Lake Pichola East Bank, Udaipur 313001',
    neighborhood: 'Old City Courtyard',
    latitude: 24.5764,
    longitude: 73.6808,
    short_description: 'Restored terracotta sandstone courtyard palace with arched colonnades and tranquil pool.',
    description:
      'Surya Haveli Heritage Palace brings centuries-old Rajasthani masonry into the present with airy suites, palm-shaded colonnades, and a cool emerald courtyard pool. Guests savor rooftop sunset dinners, traditional block-print workshops, and warm personalized hospitality.',
    cover_image: '/images/hotel-heritage.jpg',
    gallery: ['/images/hotel-heritage.jpg', '/images/room-suite.jpg', '/images/room-king.jpg', '/images/room-loft.jpg'],
    amenities: ['Free Wi-Fi', 'Infinity Pool', 'Spa', 'Breakfast Available', 'Airport Shuttle', 'Parking', 'Concierge', 'Rooftop Dining'],
    check_in_from: '14:00',
    check_in_until: '23:00',
    check_out_until: '11:00',
    children_policy: 'Children of all ages are welcome.',
    pets_policy: 'Pets are not allowed.',
    distance_center_km: 0.9,
    is_featured: 1,
    rooms: [
      {
        id: 'room_haveli_king',
        name: 'Courtyard Archway King',
        description: 'Sandstone-toned sanctuary overlooking the palm courtyard and reflection pool.',
        bed_configuration: '1 extra-large king bed',
        size_sqm: 42,
        max_adults: 2,
        max_children: 1,
        total_inventory: 6,
        base_rate_cents: 19500,
        amenities: ['Pool View', 'Rain Shower', 'Air Conditioning', 'Artisan Tea Bar', 'Free Wi-Fi'],
        image_url: '/images/room-king.jpg',
        view_type: 'Courtyard pool view',
      },
      {
        id: 'room_haveli_twin',
        name: 'Veranda Heritage Twin',
        description: 'Serene twin suite opening onto breezy carved sandstone galleries.',
        bed_configuration: '2 single twin beds',
        size_sqm: 38,
        max_adults: 2,
        max_children: 1,
        total_inventory: 4,
        base_rate_cents: 17500,
        amenities: ['Gallery Veranda', 'Walk-in Shower', 'Air Conditioning', 'Free Wi-Fi'],
        image_url: '/images/room-twin.jpg',
        view_type: 'Courtyard view',
      },
      {
        id: 'room_haveli_suite',
        name: 'Maharaja Palace Suite',
        description: 'Expansive living salon and bedroom suite celebrating sunlit sandstone craft.',
        bed_configuration: '1 king bed + 1 daybed',
        size_sqm: 72,
        max_adults: 3,
        max_children: 2,
        total_inventory: 3,
        base_rate_cents: 32500,
        amenities: ['Separate Salon', 'Soaking Tub', 'Complimentary Airport Pickup', 'Breakfast Included', 'Free Wi-Fi'],
        image_url: '/images/room-suite.jpg',
        view_type: 'Lake & courtyard view',
      },
    ],
    reviews: [
      {
        id: 'rev_haveli_1',
        guest_name: 'Ananya Deshmukh',
        guest_country: 'India',
        traveler_type: 'Family',
        cleanliness: 9.6,
        comfort: 9.5,
        location: 9.7,
        staff: 9.9,
        value: 9.6,
        title: 'Timeless architecture and extraordinary warmth',
        comment: 'The courtyard pool at afternoon golden hour looks straight out of a painting. Everyone on staff knew our names and made our parents feel completely at ease.',
        daysAgo: 7,
      },
    ],
  },
  {
    id: 'prop_mercer_loft',
    slug: 'mercer-loft-apartments-lisbon',
    name: 'The Mercer Loft Apartments',
    property_type: 'apartment',
    star_rating: 4,
    city: 'Lisbon',
    country: 'Portugal',
    address: 'Rua do Alecrim 88, 1200-018 Lisboa',
    neighborhood: 'Chiado District',
    latitude: 38.7097,
    longitude: -9.1436,
    short_description: 'Sun-drenched brick and steel serviced apartments ideal for longer city stays and families.',
    description:
      'Set on a leafy boulevard in historic Chiado, The Mercer Loft Apartments combines the independence of a design residence with 24-hour front-desk hospitality. High ceilings, herringbone oak floors, espresso kitchens, and neighborhood cafés outside make it effortless to live like a local.',
    cover_image: '/images/hotel-urban.jpg',
    gallery: ['/images/hotel-urban.jpg', '/images/room-loft.jpg', '/images/room-king.jpg', '/images/room-twin.jpg'],
    amenities: ['Free Wi-Fi', 'Gym', 'Pet Friendly', 'Parking', 'Kitchenette', 'Laundry', 'Workspace'],
    check_in_from: '15:00',
    check_in_until: '23:30',
    check_out_until: '11:00',
    children_policy: 'Children of all ages are welcome.',
    pets_policy: 'Pets welcome at no extra charge.',
    distance_center_km: 0.4,
    is_featured: 0,
    rooms: [
      {
        id: 'room_mercer_loft',
        name: 'Chiado Duplex Family Loft',
        description: 'Bright open-plan loft with mezzanine sleeping area, dining nook, and tall steel windows.',
        bed_configuration: '1 king bed + 2 mezzanine beds',
        size_sqm: 56,
        max_adults: 4,
        max_children: 2,
        total_inventory: 5,
        base_rate_cents: 22500,
        amenities: ['Full Kitchenette', 'Mezzanine Level', 'Washer/Dryer', 'High-Speed Wi-Fi', 'Dining Nook'],
        image_url: '/images/room-loft.jpg',
        view_type: 'City street view',
      },
      {
        id: 'room_mercer_king',
        name: 'Studio Terrace King',
        description: 'Airy minimalist studio tailored for couples or solo remote workers.',
        bed_configuration: '1 king bed',
        size_sqm: 33,
        max_adults: 2,
        max_children: 0,
        total_inventory: 6,
        base_rate_cents: 16500,
        amenities: ['Espresso Bar', 'Dedicated Desk', 'Smart TV', 'Air Conditioning', 'Free Wi-Fi'],
        image_url: '/images/room-king.jpg',
        view_type: 'Courtyard view',
      },
    ],
    reviews: [
      {
        id: 'rev_mercer_1',
        guest_name: 'Sofia Almeida',
        guest_country: 'Portugal',
        traveler_type: 'Family',
        cleanliness: 9.3,
        comfort: 9.2,
        location: 9.6,
        staff: 9.1,
        value: 9.4,
        title: 'Ideal layout for families exploring Lisbon',
        comment: 'The kids adored the timber mezzanine loft. Super walkable to riverside tram stops and great bakeries right downstairs.',
        daysAgo: 15,
      },
    ],
  },
];

export function seedDatabase(db: AppDatabase, force = false): void {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM properties').get() as { count: number };
  if (countRow.count > 0 && !force) {
    return;
  }

  const today = todayUtcIso();
  const nowIso = new Date().toISOString();

  const tx = db.transaction(() => {
    if (force) {
      db.exec(`
        DELETE FROM audit_logs;
        DELETE FROM reviews;
        DELETE FROM reservations;
        DELETE FROM room_inventory;
        DELETE FROM rate_plans;
        DELETE FROM room_types;
        DELETE FROM promo_codes;
        DELETE FROM properties;
      `);
    }

    const insertProperty = db.prepare(`
      INSERT INTO properties (
        id, slug, name, property_type, star_rating, city, country, address, neighborhood,
        latitude, longitude, short_description, description, cover_image, gallery_json, amenities_json,
        check_in_from, check_in_until, check_out_until, children_policy, pets_policy,
        review_score, review_count, distance_center_km, is_featured, created_at
      ) VALUES (
        @id, @slug, @name, @property_type, @star_rating, @city, @country, @address, @neighborhood,
        @latitude, @longitude, @short_description, @description, @cover_image, @gallery_json, @amenities_json,
        @check_in_from, @check_in_until, @check_out_until, @children_policy, @pets_policy,
        @review_score, @review_count, @distance_center_km, @is_featured, @created_at
      )
    `);

    const insertRoomType = db.prepare(`
      INSERT INTO room_types (
        id, property_id, name, description, bed_configuration, size_sqm,
        max_adults, max_children, total_inventory, base_rate_cents,
        amenities_json, image_url, is_smoking_allowed, view_type
      ) VALUES (
        @id, @property_id, @name, @description, @bed_configuration, @size_sqm,
        @max_adults, @max_children, @total_inventory, @base_rate_cents,
        @amenities_json, @image_url, 0, @view_type
      )
    `);

    const insertRatePlan = db.prepare(`
      INSERT INTO rate_plans (
        id, room_type_id, code, name, description, meal_plan,
        price_multiplier, fixed_addon_cents, is_refundable,
        free_cancellation_hours, prepayment_required, pay_at_property_allowed
      ) VALUES (
        @id, @room_type_id, @code, @name, @description, @meal_plan,
        @price_multiplier, @fixed_addon_cents, @is_refundable,
        @free_cancellation_hours, @prepayment_required, @pay_at_property_allowed
      )
    `);

    const insertInventory = db.prepare(`
      INSERT INTO room_inventory (
        room_type_id, stay_date, total_rooms, reserved_rooms, blocked_rooms,
        price_cents, stop_sell, min_stay_nights
      ) VALUES (
        @room_type_id, @stay_date, @total_rooms, @reserved_rooms, @blocked_rooms,
        @price_cents, @stop_sell, @min_stay_nights
      )
    `);

    const insertReview = db.prepare(`
      INSERT INTO reviews (
        id, property_id, reservation_id, guest_name, guest_country, traveler_type,
        score_cleanliness, score_comfort, score_location, score_staff, score_value,
        overall_score, title, comment, created_at
      ) VALUES (
        @id, @property_id, NULL, @guest_name, @guest_country, @traveler_type,
        @score_cleanliness, @score_comfort, @score_location, @score_staff, @score_value,
        @overall_score, @title, @comment, @created_at
      )
    `);

    for (const p of SEED_PROPERTIES) {
      const avgScores = p.reviews.map(
        (r) => (r.cleanliness + r.comfort + r.location + r.staff + r.value) / 5
      );
      const reviewScore =
        avgScores.length > 0
          ? Math.round((avgScores.reduce((a, b) => a + b, 0) / avgScores.length) * 10) / 10
          : 9.0;

      insertProperty.run({
        id: p.id,
        slug: p.slug,
        name: p.name,
        property_type: p.property_type,
        star_rating: p.star_rating,
        city: p.city,
        country: p.country,
        address: p.address,
        neighborhood: p.neighborhood,
        latitude: p.latitude,
        longitude: p.longitude,
        short_description: p.short_description,
        description: p.description,
        cover_image: p.cover_image,
        gallery_json: JSON.stringify(p.gallery),
        amenities_json: JSON.stringify(p.amenities),
        check_in_from: p.check_in_from,
        check_in_until: p.check_in_until,
        check_out_until: p.check_out_until,
        children_policy: p.children_policy,
        pets_policy: p.pets_policy,
        review_score: reviewScore,
        review_count: p.reviews.length,
        distance_center_km: p.distance_center_km,
        is_featured: p.is_featured,
        created_at: nowIso,
      });

      for (const room of p.rooms) {
        insertRoomType.run({
          id: room.id,
          property_id: p.id,
          name: room.name,
          description: room.description,
          bed_configuration: room.bed_configuration,
          size_sqm: room.size_sqm,
          max_adults: room.max_adults,
          max_children: room.max_children,
          total_inventory: room.total_inventory,
          base_rate_cents: room.base_rate_cents,
          amenities_json: JSON.stringify(room.amenities),
          image_url: room.image_url,
          view_type: room.view_type,
        });

        // Standard Booking.com-style rate plan trio
        insertRatePlan.run({
          id: `${room.id}_flex`,
          room_type_id: room.id,
          code: 'FLEX',
          name: 'Flexible Standard Rate',
          description: 'Free cancellation up to 48 hours before check-in. No prepayment needed — pay at property.',
          meal_plan: 'room_only',
          price_multiplier: 1.0,
          fixed_addon_cents: 0,
          is_refundable: 1,
          free_cancellation_hours: 48,
          prepayment_required: 0,
          pay_at_property_allowed: 1,
        });

        insertRatePlan.run({
          id: `${room.id}_bb`,
          room_type_id: room.id,
          code: 'BB',
          name: 'Bed & Breakfast Flexible',
          description: 'Daily artisan breakfast included. Free cancellation up to 24 hours before check-in.',
          meal_plan: 'breakfast_included',
          price_multiplier: 1.0,
          fixed_addon_cents: 2800,
          is_refundable: 1,
          free_cancellation_hours: 24,
          prepayment_required: 0,
          pay_at_property_allowed: 1,
        });

        insertRatePlan.run({
          id: `${room.id}_nrf`,
          room_type_id: room.id,
          code: 'NRF',
          name: 'Non-Refundable Saver',
          description: 'Save 15% off standard rate. Non-refundable demo card hold charged on booking.',
          meal_plan: 'room_only',
          price_multiplier: 0.85,
          fixed_addon_cents: 0,
          is_refundable: 0,
          free_cancellation_hours: 0,
          prepayment_required: 1,
          pay_at_property_allowed: 0,
        });

        // Seed 90 days of inventory & dynamic weekend rates
        for (let offset = 0; offset < 90; offset += 1) {
          const stayDate = addDays(today, offset);
          const weekend = isWeekendNight(stayDate);
          const priceCents = weekend
            ? Math.round((room.base_rate_cents * 1.18) / 100) * 100
            : room.base_rate_cents;

          // Keep a single room maintenance-blocked far enough out so Extranet calendar looks authentic
          const blocked = room.id === 'room_azure_suite' && offset >= 20 && offset <= 22 ? 1 : 0;

          insertInventory.run({
            room_type_id: room.id,
            stay_date: stayDate,
            total_rooms: room.total_inventory,
            reserved_rooms: 0,
            blocked_rooms: blocked,
            price_cents: priceCents,
            stop_sell: 0,
            min_stay_nights: 1,
          });
        }
      }

      for (const r of p.reviews) {
        const overall = Math.round(((r.cleanliness + r.comfort + r.location + r.staff + r.value) / 5) * 10) / 10;
        const createdAt = new Date(Date.now() - r.daysAgo * 86_400_000).toISOString();
        insertReview.run({
          id: r.id,
          property_id: p.id,
          guest_name: r.guest_name,
          guest_country: r.guest_country,
          traveler_type: r.traveler_type,
          score_cleanliness: r.cleanliness,
          score_comfort: r.comfort,
          score_location: r.location,
          score_staff: r.staff,
          score_value: r.value,
          overall_score: overall,
          title: r.title,
          comment: r.comment,
          created_at: createdAt,
        });
      }
    }

    // Seed promo codes
    const insertPromo = db.prepare(`
      INSERT INTO promo_codes (
        code, description, discount_percent, max_discount_cents, min_nights,
        min_subtotal_cents, valid_from, valid_until, max_uses, used_count, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertPromo.run(
      'WELCOME10',
      '10% off your first HavenStay reservation (up to $120).',
      10,
      12000,
      1,
      0,
      addDays(today, -30),
      addDays(today, 365),
      1000,
      0,
      1
    );
    insertPromo.run(
      'WEEKEND15',
      '15% off stays of 2 nights or more (up to $200).',
      15,
      20000,
      2,
      25000,
      addDays(today, -30),
      addDays(today, 365),
      500,
      0,
      1
    );
    insertPromo.run(
      'LONGSTAY20',
      '20% off extended stays of 4+ nights (up to $350).',
      20,
      35000,
      4,
      50000,
      addDays(today, -30),
      addDays(today, 365),
      250,
      0,
      1
    );

    // Seed sample reservations for instant demo exploration (My Bookings & Extranet)
    const demoCheckIn1 = addDays(today, 10);
    const demoCheckOut1 = addDays(today, 13);
    const freeCancel1 = computeFreeCancellationUntil(demoCheckIn1, '15:00', 48, true);

    const demoBreakdown1 = [0, 1, 2].map((d) => {
      const date = addDays(demoCheckIn1, d);
      const rate = isWeekendNight(date) ? 40100 : 34000;
      return { date, baseNightlyCents: rate, ratePlanNightlyCents: rate };
    });
    const subtotal1 = demoBreakdown1.reduce((acc, item) => acc + item.ratePlanNightlyCents, 0);
    const taxes1 = Math.round(subtotal1 * 0.12);
    const cityFee1 = 450 * 3;
    const total1 = subtotal1 + taxes1 + cityFee1;

    db.prepare(`
      INSERT INTO reservations (
        id, confirmation_code, pin_code, idempotency_key,
        property_id, room_type_id, rate_plan_id,
        property_name, room_type_name, rate_plan_name, meal_plan,
        is_refundable, free_cancellation_until, cancellation_policy_snapshot,
        check_in, check_out, nights, rooms, adults, children,
        guest_full_name, guest_email, guest_phone, booking_for_other,
        estimated_arrival_time, special_requests,
        payment_method, payment_status, payment_reference,
        promo_code, room_subtotal_cents, discount_cents, taxes_cents, city_fee_cents, total_cents, refund_cents,
        currency, nightly_breakdown_json, status, cancellation_reason, cancelled_at, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 0, ?, ?, ?, 0, 'USD', ?, 'CONFIRMED', NULL, NULL, ?, ?)
    `).run(
      'res_demo_001',
      'HS-DEMO01',
      '4821',
      'prop_azure_cliff',
      'room_azure_king',
      'room_azure_king_flex',
      'The Azure Cliff Resort',
      'Sea Terrace Deluxe King',
      'Flexible Standard Rate',
      'room_only',
      1,
      freeCancel1,
      'Free cancellation up to 48 hours before check-in. No prepayment needed — pay at property.',
      demoCheckIn1,
      demoCheckOut1,
      3,
      1,
      2,
      0,
      'Maya Lin',
      'maya.lin@example.com',
      '+1 415 555 0194',
      0,
      '15:00 - 16:00',
      'High floor terrace if available, late arrival note.',
      'pay_at_property',
      'pending',
      'PAY-DEMO-A102B3',
      subtotal1,
      taxes1,
      cityFee1,
      total1,
      JSON.stringify(demoBreakdown1),
      nowIso,
      nowIso
    );

    const updateInvStmt = db.prepare(
      'UPDATE room_inventory SET reserved_rooms = reserved_rooms + 1 WHERE room_type_id = ? AND stay_date = ?'
    );
    for (let d = 0; d < 3; d += 1) {
      updateInvStmt.run('room_azure_king', addDays(demoCheckIn1, d));
    }

    // Second sample reservation arriving today (great for Extranet arrivals KPI & check-in demo)
    const demoCheckIn2 = today;
    const demoCheckOut2 = addDays(today, 2);
    const demoBreakdown2 = [0, 1].map((d) => {
      const date = addDays(demoCheckIn2, d);
      const base = isWeekendNight(date) ? 33600 : 28500;
      return { date, baseNightlyCents: base, ratePlanNightlyCents: base + 2800 };
    });
    const subtotal2 = demoBreakdown2.reduce((acc, item) => acc + item.ratePlanNightlyCents, 0);
    const taxes2 = Math.round(subtotal2 * 0.12);
    const cityFee2 = 450 * 2;
    const total2 = subtotal2 + taxes2 + cityFee2;

    db.prepare(`
      INSERT INTO reservations (
        id, confirmation_code, pin_code, idempotency_key,
        property_id, room_type_id, rate_plan_id,
        property_name, room_type_name, rate_plan_name, meal_plan,
        is_refundable, free_cancellation_until, cancellation_policy_snapshot,
        check_in, check_out, nights, rooms, adults, children,
        guest_full_name, guest_email, guest_phone, booking_for_other,
        estimated_arrival_time, special_requests,
        payment_method, payment_status, payment_reference,
        promo_code, room_subtotal_cents, discount_cents, taxes_cents, city_fee_cents, total_cents, refund_cents,
        currency, nightly_breakdown_json, status, cancellation_reason, cancelled_at, created_at, updated_at
      ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 0, ?, ?, ?, 0, 'USD', ?, 'CONFIRMED', NULL, NULL, ?, ?)
    `).run(
      'res_demo_002',
      'HS-ARRIVE',
      '7319',
      'prop_grand_marina',
      'room_marina_king',
      'room_marina_king_bb',
      'Grand Marina Waterfront Hotel',
      'Harbor Premier King',
      'Bed & Breakfast Flexible',
      'breakfast_included',
      1,
      computeFreeCancellationUntil(demoCheckIn2, '14:00', 24, true),
      'Daily artisan breakfast included. Free cancellation up to 24 hours before check-in.',
      demoCheckIn2,
      demoCheckOut2,
      2,
      1,
      1,
      0,
      'Liam OConnor',
      'liam.oconnor@example.com',
      '+44 20 7946 0958',
      0,
      '16:00 - 17:00',
      'Quiet room away from elevators.',
      'demo_card_hold',
      'authorized',
      'PAY-DEMO-F94D11',
      subtotal2,
      taxes2,
      cityFee2,
      total2,
      JSON.stringify(demoBreakdown2),
      nowIso,
      nowIso
    );

    for (let d = 0; d < 2; d += 1) {
      updateInvStmt.run('room_marina_king', addDays(demoCheckIn2, d));
    }

    db.prepare(`
      INSERT INTO audit_logs (entity_type, entity_id, action, actor, details_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      'system',
      'seed',
      'DATABASE_SEEDED',
      'system',
      JSON.stringify({ properties: SEED_PROPERTIES.length, inventoryDays: 90, demoCodes: ['HS-DEMO01', 'HS-ARRIVE'] }),
      nowIso
    );
  });

  tx();
}
