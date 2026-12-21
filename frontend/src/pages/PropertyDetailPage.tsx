import {
  AlertCircle,
  BedDouble,
  Check,
  ChevronRight,
  Clock,
  Coffee,
  Eye,
  MapPin,
  Maximize2,
  ShieldCheck,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SearchBar, type SearchFormValues } from '../components/SearchBar';
import { useCurrency } from '../context/CurrencyContext';
import { api } from '../services/api';
import type { PropertyDetailResponse } from '../types/hospitality';
import { formatDateTime, formatMoney, getDefaultDates, mealPlanLabel, scoreLabel } from '../utils/format';

export function PropertyDetailPage() {
  const { idOrSlug } = useParams<{ idOrSlug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { currency } = useCurrency();
  const defaults = getDefaultDates();

  const [formValues, setFormValues] = useState<SearchFormValues>({
    destination: '',
    checkIn: searchParams.get('checkIn') ?? defaults.checkIn,
    checkOut: searchParams.get('checkOut') ?? defaults.checkOut,
    adults: Number(searchParams.get('adults') ?? 2) || 2,
    children: Number(searchParams.get('children') ?? 0) || 0,
    rooms: Number(searchParams.get('rooms') ?? 1) || 1,
  });

  const [criteria, setCriteria] = useState({
    checkIn: formValues.checkIn,
    checkOut: formValues.checkOut,
    adults: formValues.adults,
    children: formValues.children,
    rooms: formValues.rooms,
  });

  const [data, setData] = useState<PropertyDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Review form state
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    guestName: '',
    guestCountry: 'India',
    travelerType: 'Couple',
    cleanliness: 9,
    comfort: 9,
    location: 9,
    staff: 9,
    value: 9,
    title: '',
    comment: '',
  });
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const loadProperty = useCallback(async () => {
    if (!idOrSlug) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await api.getPropertyDetail(idOrSlug, criteria);
      setData(detail);
      setFormValues((prev) => ({ ...prev, destination: detail.property.city }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load property details.');
    } finally {
      setLoading(false);
    }
  }, [idOrSlug, criteria]);

  useEffect(() => {
    loadProperty();
  }, [loadProperty]);

  const handleDatesUpdate = (next: SearchFormValues) => {
    setCriteria({
      checkIn: next.checkIn,
      checkOut: next.checkOut,
      adults: next.adults,
      children: next.children,
      rooms: next.rooms,
    });
    setSearchParams({
      checkIn: next.checkIn,
      checkOut: next.checkOut,
      adults: String(next.adults),
      children: String(next.children),
      rooms: String(next.rooms),
    });
  };

  const handleReserve = (roomTypeId: string, ratePlanId: string) => {
    if (!data) return;
    const qs = new URLSearchParams({
      propertyId: data.property.id,
      propertySlug: data.property.slug,
      roomTypeId,
      ratePlanId,
      checkIn: criteria.checkIn,
      checkOut: criteria.checkOut,
      adults: String(criteria.adults),
      children: String(criteria.children),
      rooms: String(criteria.rooms),
    });
    navigate(`/checkout?${qs.toString()}`);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setReviewSubmitting(true);
    setReviewError(null);
    try {
      await api.submitReview(data.property.id, reviewForm);
      setShowReviewModal(false);
      setReviewForm({
        guestName: '',
        guestCountry: 'India',
        travelerType: 'Couple',
        cleanliness: 9,
        comfort: 9,
        location: 9,
        staff: 9,
        value: 9,
        title: '',
        comment: '',
      });
      await loadProperty();
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="container" style={{ padding: '40px 20px' }}>
        <div className="skeleton-card" style={{ height: 340, marginBottom: 20 }} />
        <div className="skeleton-card" style={{ height: 180 }} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container" style={{ padding: '40px 20px' }}>
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error ?? 'Property not found.'}</span>
        </div>
        <Link to="/" className="btn btn-primary">
          Back to stays
        </Link>
      </div>
    );
  }

  const { property, rooms, reviews, reviewBreakdown, searchCriteria } = data;
  const subGallery = property.gallery.slice(1, 4);

  return (
    <div className="container" style={{ paddingBottom: 48 }}>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Stays</Link>
        <ChevronRight size={14} />
        <Link to={`/?destination=${encodeURIComponent(property.city)}`}>{property.city}</Link>
        <ChevronRight size={14} />
        <span style={{ color: 'var(--text)', fontWeight: 600 }}>{property.name}</span>
      </nav>

      <div className="detail-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
            <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
              {property.propertyType}
            </span>
            <span className="stars">
              {Array.from({ length: property.starRating }).map((_, i) => (
                <Star key={i} size={14} fill="currentColor" strokeWidth={0} />
              ))}
            </span>
          </div>
          <h1>{property.name}</h1>
          <div className="property-location" style={{ marginTop: 6 }}>
            <MapPin size={15} color="var(--primary)" />
            <span>
              {property.address} — {property.neighborhood} ({property.distanceCenterKm} km from center)
            </span>
          </div>
        </div>

        <div className="review-chip" style={{ background: '#fff', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)' }}>
          <div className="review-chip-text">
            <div className="review-chip-label">{scoreLabel(property.reviewScore)}</div>
            <div className="review-chip-count tabular">{property.reviewCount} verified reviews</div>
          </div>
          <div className="score-box tabular" style={{ height: 42, minWidth: 42, fontSize: '1.05rem' }}>
            {property.reviewScore.toFixed(1)}
          </div>
        </div>
      </div>

      <div className="gallery-grid">
        <img src={property.coverImage} alt={property.name} />
        <div className="gallery-subgrid">
          {subGallery.map((img, i) => (
            <img key={`${img}-${i}`} src={img} alt={`${property.name} view ${i + 2}`} />
          ))}
        </div>
      </div>

      <div className="detail-grid">
        <div className="panel-card">
          <h2 style={{ fontSize: '1.25rem', marginBottom: 10 }}>About this property</h2>
          <p style={{ color: 'var(--text-secondary)', margin: '0 0 18px' }}>{property.description}</p>

          <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Popular amenities</h3>
          <div className="amenities-grid">
            {property.amenities.map((a) => (
              <div className="amenity-item" key={a}>
                <Check size={15} color="var(--success)" />
                <span>{a}</span>
              </div>
            ))}
          </div>
        </div>

        <aside className="panel-card">
          <h3 style={{ fontSize: '1.05rem', marginBottom: 12 }}>House rules & policies</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={14} color="var(--primary)" /> Check-in
              </div>
              <div className="tabular">
                From {property.checkInFrom} until {property.checkInUntil}
              </div>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={14} color="var(--primary)" /> Check-out
              </div>
              <div className="tabular">Until {property.checkOutUntil}</div>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--text)' }}>Children policy</div>
              <div>{property.childrenPolicy}</div>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: 'var(--text)' }}>Pets</div>
              <div>{property.petsPolicy}</div>
            </div>
            <div style={{ paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', gap: 7, alignItems: 'center', color: 'var(--success)', fontWeight: 600 }}>
              <ShieldCheck size={16} />
              Instant confirmation · Zero hidden fees
            </div>
          </div>
        </aside>
      </div>

      <section className="section-block" id="availability">
        <div className="section-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h2>Choose your room & rate plan</h2>
            <p className="tabular">
              Live availability for {searchCriteria.nights} {searchCriteria.nights === 1 ? 'night' : 'nights'} ·{' '}
              {searchCriteria.rooms} {searchCriteria.rooms === 1 ? 'room' : 'rooms'} · {searchCriteria.adults} adults
              {searchCriteria.children > 0 ? `, ${searchCriteria.children} children` : ''}
            </p>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <SearchBar
            values={formValues}
            onChange={setFormValues}
            onSubmit={handleDatesUpdate}
            compact
            submitLabel="Update dates"
          />
        </div>

        {rooms.map((room) => (
          <div className="room-card" key={room.id} id={`room-card-${room.id}`}>
            <div className="room-card-header">
              <img src={room.imageUrl} alt={room.name} />
              <div className="room-card-info">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <h3>{room.name}</h3>
                  {room.isAvailableForStay ? (
                    <span className={`badge ${room.availableRooms <= 2 ? 'badge-warning' : 'badge-success'} tabular`}>
                      {room.availableRooms} {room.availableRooms === 1 ? 'room' : 'rooms'} left
                    </span>
                  ) : (
                    <span className="badge badge-danger">{room.unavailableReason}</span>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>{room.description}</p>
                <div className="room-specs">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <BedDouble size={14} color="var(--primary)" /> {room.bedConfiguration}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Maximize2 size={14} color="var(--primary)" /> {room.sizeSqm} m²
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Eye size={14} color="var(--primary)" /> {room.viewType}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Users size={14} color="var(--primary)" /> Up to {room.maxAdults} adults
                    {room.maxChildren > 0 ? `, ${room.maxChildren} children` : ''}
                  </span>
                </div>
                <div className="perks-row" style={{ marginTop: 'auto' }}>
                  {room.amenities.slice(0, 5).map((am) => (
                    <span key={am} className="badge badge-neutral">
                      {am}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div>
              {room.ratePlans.map((rp) => (
                <div className="rate-plan-row" key={rp.id}>
                  <div>
                    <div className="rate-plan-name">{rp.name}</div>
                    <div className="rate-plan-desc">{rp.description}</div>
                    <div className="perks-row" style={{ marginTop: 8 }}>
                      {rp.mealPlan === 'breakfast_included' ? (
                        <span className="badge badge-info">
                          <Coffee size={12} /> {mealPlanLabel(rp.mealPlan)}
                        </span>
                      ) : (
                        <span className="badge badge-neutral">{mealPlanLabel(rp.mealPlan)}</span>
                      )}

                      {rp.isRefundable ? (
                        <span className="badge badge-success">
                          <Check size={12} /> Free cancellation
                          {rp.freeCancellationUntil ? ` until ${formatDateTime(rp.freeCancellationUntil)}` : ''}
                        </span>
                      ) : (
                        <span className="badge badge-danger">Non-refundable</span>
                      )}

                      {rp.payAtPropertyAllowed && (
                        <span className="badge badge-neutral">Pay at property allowed</span>
                      )}
                    </div>
                  </div>

                  <div className="rate-plan-price">
                    <div className="price-amount tabular" style={{ fontSize: '1.3rem' }}>
                      {formatMoney(rp.roomSubtotalCents, currency, true)}
                    </div>
                    <div className="price-meta tabular">
                      {formatMoney(rp.nightlyAverageCents, currency, true)} / night · {searchCriteria.nights} nights
                    </div>
                    <div className="price-meta">+ 12% taxes & city fee</div>
                  </div>

                  <div>
                    <button
                      type="button"
                      id={`reserve-${rp.id}`}
                      className="btn btn-primary"
                      disabled={!room.isAvailableForStay}
                      onClick={() => handleReserve(room.id, rp.id)}
                    >
                      {room.isAvailableForStay ? 'Select & reserve' : 'Unavailable'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="panel-card" id="reviews">
        <div className="section-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h2>Guest reviews</h2>
            <p className="tabular">
              Overall score {property.reviewScore.toFixed(1)} / 10 ({scoreLabel(property.reviewScore)}) from{' '}
              {property.reviewCount} guests
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => setShowReviewModal(true)}>
            Write a review
          </button>
        </div>

        <div className="review-bars">
          {Object.entries(reviewBreakdown).map(([key, value]) => (
            <div key={key}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 600 }}>
                <span style={{ textTransform: 'capitalize' }}>{key}</span>
                <span className="tabular">{value.toFixed(1)}</span>
              </div>
              <div className="review-bar-track">
                <div className="review-bar-fill" style={{ width: `${Math.min(100, value * 10)}%` }} />
              </div>
            </div>
          ))}
        </div>

        {reviews.map((r) => (
          <article className="review-item" key={r.id}>
            <div className="review-item-head">
              <div>
                <div style={{ fontWeight: 700 }}>{r.title}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {r.guestName} · {r.guestCountry} · {r.travelerType} ·{' '}
                  {new Date(r.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                </div>
              </div>
              <span className="score-box tabular" style={{ height: 32, minWidth: 32, fontSize: '0.85rem' }}>
                {r.overallScore.toFixed(1)}
              </span>
            </div>
            <p
              style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}
              dangerouslySetInnerHTML={{ __html: r.comment }}
            />
          </article>
        ))}
      </section>

      {showReviewModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Submit guest review">
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: '1.15rem' }}>Review {property.name}</h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowReviewModal(false)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {reviewError && (
              <div className="alert alert-error">
                <AlertCircle size={16} />
                <span>{reviewError}</span>
              </div>
            )}

            <form onSubmit={handleReviewSubmit} className="form-grid">
              <div className="form-field">
                <label className="form-label">Your name</label>
                <input
                  className="form-input"
                  required
                  value={reviewForm.guestName}
                  onChange={(e) => setReviewForm({ ...reviewForm, guestName: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Country</label>
                <input
                  className="form-input"
                  required
                  value={reviewForm.guestCountry}
                  onChange={(e) => setReviewForm({ ...reviewForm, guestCountry: e.target.value })}
                />
              </div>
              <div className="form-field full">
                <label className="form-label">Traveler type</label>
                <select
                  className="form-select"
                  value={reviewForm.travelerType}
                  onChange={(e) => setReviewForm({ ...reviewForm, travelerType: e.target.value })}
                >
                  <option>Couple</option>
                  <option>Solo traveler</option>
                  <option>Family</option>
                  <option>Business traveler</option>
                  <option>Group</option>
                </select>
              </div>
              {(['cleanliness', 'comfort', 'location', 'staff', 'value'] as const).map((field) => (
                <div className="form-field" key={field}>
                  <label className="form-label" style={{ textTransform: 'capitalize' }}>
                    {field}: <span className="tabular">{reviewForm[field]}/10</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={reviewForm[field]}
                    onChange={(e) => setReviewForm({ ...reviewForm, [field]: Number(e.target.value) })}
                    className="range-input"
                  />
                </div>
              ))}
              <div className="form-field full">
                <label className="form-label">Headline</label>
                <input
                  className="form-input"
                  required
                  minLength={3}
                  placeholder="Sum up your stay in a sentence"
                  value={reviewForm.title}
                  onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                />
              </div>
              <div className="form-field full">
                <label className="form-label">Your review</label>
                <textarea
                  className="form-textarea"
                  required
                  minLength={10}
                  placeholder="What did you appreciate most about the property?"
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                />
              </div>
              <div className="form-field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowReviewModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={reviewSubmitting}>
                  {reviewSubmitting ? 'Submitting…' : 'Submit review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
