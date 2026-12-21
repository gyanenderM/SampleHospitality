import { AlertCircle, SlidersHorizontal, Tag } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PropertyCard } from '../components/PropertyCard';
import { SearchBar, type SearchFormValues } from '../components/SearchBar';
import { api } from '../services/api';
import type { Destination, PromoOffer, PropertySearchItem } from '../types/hospitality';
import { getDefaultDates } from '../utils/format';

const PROPERTY_TYPE_OPTIONS = [
  { value: 'hotel', label: 'Hotels' },
  { value: 'resort', label: 'Resorts' },
  { value: 'boutique', label: 'Boutique Stays' },
  { value: 'apartment', label: 'Apartments' },
];

const AMENITY_OPTIONS = ['Free Wi-Fi', 'Infinity Pool', 'Spa', 'Gym', 'Parking', 'Airport Shuttle', 'Pet Friendly'];

export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const defaults = getDefaultDates();

  const [formValues, setFormValues] = useState<SearchFormValues>({
    destination: searchParams.get('destination') ?? '',
    checkIn: searchParams.get('checkIn') ?? defaults.checkIn,
    checkOut: searchParams.get('checkOut') ?? defaults.checkOut,
    adults: Number(searchParams.get('adults') ?? 2) || 2,
    children: Number(searchParams.get('children') ?? 0) || 0,
    rooms: Number(searchParams.get('rooms') ?? 1) || 1,
  });

  const [appliedSearch, setAppliedSearch] = useState<SearchFormValues>(formValues);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [promos, setPromos] = useState<PromoOffer[]>([]);
  const [properties, setProperties] = useState<PropertySearchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [maxPrice, setMaxPrice] = useState(700);
  const [stars, setStars] = useState<number[]>([]);
  const [propertyTypes, setPropertyTypes] = useState<string[]>([]);
  const [amenities, setAmenities] = useState<string[]>([]);
  const [freeCancellation, setFreeCancellation] = useState(false);
  const [breakfastIncluded, setBreakfastIncluded] = useState(false);
  const [minScore, setMinScore] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'recommended' | 'price_asc' | 'price_desc' | 'rating_desc' | 'stars_desc'>(
    'recommended'
  );

  useEffect(() => {
    api.getDestinations().then((res) => setDestinations(res.destinations)).catch(() => {});
    api.getPromos().then((res) => setPromos(res.promos)).catch(() => {});
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchProperties({
        destination: appliedSearch.destination,
        checkIn: appliedSearch.checkIn,
        checkOut: appliedSearch.checkOut,
        adults: appliedSearch.adults,
        children: appliedSearch.children,
        rooms: appliedSearch.rooms,
        maxPrice: maxPrice < 700 ? maxPrice : undefined,
        stars: stars.length > 0 ? stars.join(',') : undefined,
        propertyTypes: propertyTypes.length > 0 ? propertyTypes.join(',') : undefined,
        amenities: amenities.length > 0 ? amenities.join(',') : undefined,
        freeCancellation,
        breakfastIncluded,
        minScore: minScore > 0 ? minScore : undefined,
        sortBy,
      });
      setProperties(res.properties);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load properties right now.');
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, maxPrice, stars, propertyTypes, amenities, freeCancellation, breakfastIncluded, minScore, sortBy]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  const handleSearchSubmit = (next: SearchFormValues) => {
    setAppliedSearch(next);
    const params = new URLSearchParams();
    if (next.destination) params.set('destination', next.destination);
    params.set('checkIn', next.checkIn);
    params.set('checkOut', next.checkOut);
    params.set('adults', String(next.adults));
    params.set('children', String(next.children));
    params.set('rooms', String(next.rooms));
    setSearchParams(params);
  };

  const resetFilters = () => {
    setMaxPrice(700);
    setStars([]);
    setPropertyTypes([]);
    setAmenities([]);
    setFreeCancellation(false);
    setBreakfastIncluded(false);
    setMinScore(0);
    setSortBy('recommended');
  };

  const toggleItem = <T,>(list: T[], item: T, setter: (next: T[]) => void) => {
    setter(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  };

  const searchQueryString = new URLSearchParams({
    checkIn: appliedSearch.checkIn,
    checkOut: appliedSearch.checkOut,
    adults: String(appliedSearch.adults),
    children: String(appliedSearch.children),
    rooms: String(appliedSearch.rooms),
  }).toString();

  return (
    <div>
      <section className="hero-banner">
        <img
          src="/images/hero-resort.jpg"
          alt="Oceanfront limestone resort at twilight"
          className="hero-bg-img"
        />
        <div className="hero-scrim" />
        <div className="container hero-content">
          <h1 className="hero-title">Find stays that fit your trip, instantly.</h1>
          <p className="hero-subtitle">
            Compare live room availability, flexible cancellation rates, and transparent tax breakdowns across
            curated hotels, resorts, and apartments.
          </p>
        </div>
      </section>

      <div className="container">
        <div className="search-bar-anchor">
          <SearchBar values={formValues} onChange={setFormValues} onSubmit={handleSearchSubmit} />
        </div>

        {destinations.length > 0 && (
          <section className="section-block" aria-label="Popular destinations">
            <div className="section-header">
              <div>
                <h2>Explore destinations</h2>
                <p>Select a destination to filter live room inventory</p>
              </div>
              {appliedSearch.destination && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    const next = { ...formValues, destination: '' };
                    setFormValues(next);
                    handleSearchSubmit(next);
                  }}
                >
                  Show all destinations
                </button>
              )}
            </div>
            <div className="destinations-grid">
              {destinations.map((dest) => {
                const isActive = appliedSearch.destination.toLowerCase() === dest.city.toLowerCase();
                return (
                  <button
                    key={`${dest.city}-${dest.country}`}
                    type="button"
                    className={`destination-card${isActive ? ' active' : ''}`}
                    onClick={() => {
                      const next = { ...formValues, destination: isActive ? '' : dest.city };
                      setFormValues(next);
                      handleSearchSubmit(next);
                    }}
                  >
                    <img src={dest.image} alt={`${dest.city}, ${dest.country}`} loading="lazy" />
                    <div className="destination-card-body">
                      <div className="destination-city">{dest.city}</div>
                      <div className="destination-meta">
                        {dest.country} · {dest.propertyCount} {dest.propertyCount === 1 ? 'stay' : 'stays'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {promos.length > 0 && (
          <div className="promo-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Tag size={18} color="var(--primary)" />
              <span style={{ fontWeight: 600, color: 'var(--navy)' }}>
                Seasonal savings available at checkout:
              </span>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {promos.map((p) => (
                <span key={p.code} className="promo-code-chip" title={p.description}>
                  {p.code} · {p.discountPercent}% off ({p.minNights}+ nights)
                </span>
              ))}
            </div>
          </div>
        )}

        <section className="results-layout" aria-label="Search results">
          <aside className="filters-panel">
            <div className="filters-header">
              <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <SlidersHorizontal size={15} /> Filter stays
              </h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                Reset
              </button>
            </div>

            <div className="filter-group">
              <div className="filter-group-title">
                Max nightly rate: <span className="tabular">{maxPrice >= 700 ? 'Any' : `$${maxPrice}`}</span>
              </div>
              <input
                type="range"
                min={150}
                max={700}
                step={25}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="range-input"
              />
            </div>

            <div className="filter-group">
              <div className="filter-group-title">Booking flexibility</div>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={freeCancellation}
                  onChange={(e) => setFreeCancellation(e.target.checked)}
                />
                <span>Free cancellation</span>
              </label>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={breakfastIncluded}
                  onChange={(e) => setBreakfastIncluded(e.target.checked)}
                />
                <span>Breakfast included</span>
              </label>
            </div>

            <div className="filter-group">
              <div className="filter-group-title">Property type</div>
              {PROPERTY_TYPE_OPTIONS.map((opt) => (
                <label className="filter-check" key={opt.value}>
                  <input
                    type="checkbox"
                    checked={propertyTypes.includes(opt.value)}
                    onChange={() => toggleItem(propertyTypes, opt.value, setPropertyTypes)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            <div className="filter-group">
              <div className="filter-group-title">Star rating</div>
              {[5, 4, 3].map((s) => (
                <label className="filter-check" key={s}>
                  <input type="checkbox" checked={stars.includes(s)} onChange={() => toggleItem(stars, s, setStars)} />
                  <span>{s} stars</span>
                </label>
              ))}
            </div>

            <div className="filter-group">
              <div className="filter-group-title">Guest review score</div>
              <select
                className="form-select"
                style={{ width: '100%' }}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
              >
                <option value={0}>Any score</option>
                <option value={9.0}>Wonderful: 9.0+</option>
                <option value={9.3}>Superb: 9.3+</option>
                <option value={9.5}>Exceptional: 9.5+</option>
              </select>
            </div>

            <div className="filter-group">
              <div className="filter-group-title">Amenities</div>
              {AMENITY_OPTIONS.map((am) => (
                <label className="filter-check" key={am}>
                  <input
                    type="checkbox"
                    checked={amenities.includes(am)}
                    onChange={() => toggleItem(amenities, am, setAmenities)}
                  />
                  <span>{am}</span>
                </label>
              ))}
            </div>
          </aside>

          <div>
            <div className="results-toolbar">
              <div className="results-count tabular">
                {loading
                  ? 'Searching availability…'
                  : `${properties.length} ${properties.length === 1 ? 'property' : 'properties'} available`}
                {appliedSearch.destination ? ` in "${appliedSearch.destination}"` : ''}
              </div>

              <select
                id="sort-select"
                aria-label="Sort results"
                className="sort-select"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(
                    e.target.value as 'recommended' | 'price_asc' | 'price_desc' | 'rating_desc' | 'stars_desc'
                  )
                }
              >
                <option value="recommended">Sort by: Recommended</option>
                <option value="price_asc">Price (lowest first)</option>
                <option value="price_desc">Price (highest first)</option>
                <option value="rating_desc">Guest rating (highest first)</option>
                <option value="stars_desc">Star rating (highest first)</option>
              </select>
            </div>

            {error && (
              <div className="alert alert-error">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="property-list">
                <div className="skeleton-card" />
                <div className="skeleton-card" />
                <div className="skeleton-card" />
              </div>
            ) : properties.length === 0 ? (
              <div className="empty-state">
                <h3 style={{ marginBottom: 8 }}>No properties match your filters</h3>
                <p style={{ marginBottom: 16 }}>
                  Try broadening your price ceiling, guest count, or destination search.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    resetFilters();
                    const next = { ...formValues, destination: '' };
                    setFormValues(next);
                    handleSearchSubmit(next);
                  }}
                >
                  Clear search & filters
                </button>
              </div>
            ) : (
              <div className="property-list">
                {properties.map((p) => (
                  <PropertyCard key={p.id} property={p} searchQueryString={searchQueryString} />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
