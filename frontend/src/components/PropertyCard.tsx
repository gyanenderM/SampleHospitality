import { Check, Coffee, MapPin, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCurrency } from '../context/CurrencyContext';
import type { PropertySearchItem } from '../types/hospitality';
import { formatMoney, scoreLabel } from '../utils/format';

interface PropertyCardProps {
  property: PropertySearchItem;
  searchQueryString: string;
}

export function PropertyCard({ property, searchQueryString }: PropertyCardProps) {
  const { currency } = useCurrency();
  const detailUrl = `/properties/${property.slug}?${searchQueryString}`;

  return (
    <article className="property-card" id={`property-card-${property.id}`}>
      <Link to={detailUrl} className="property-card-media" aria-label={property.name}>
        <img src={property.coverImage} alt={`${property.name} in ${property.city}`} loading="lazy" />
      </Link>

      <div className="property-card-body">
        <div className="property-card-title-row">
          <Link to={detailUrl} className="property-card-title">
            {property.name}
          </Link>
          <span className="stars" aria-label={`${property.starRating} stars`}>
            {Array.from({ length: property.starRating }).map((_, idx) => (
              <Star key={idx} size={13} fill="currentColor" strokeWidth={0} />
            ))}
          </span>
        </div>

        <div className="property-location">
          <MapPin size={13} color="var(--primary)" />
          <span>
            {property.neighborhood}, {property.city}, {property.country} · {property.distanceCenterKm} km from center
          </span>
        </div>

        <p className="property-short-desc">{property.shortDescription}</p>

        <div className="room-snippet">
          <span className="room-snippet-name">{property.bestRoomName}</span>
          <span className="room-snippet-bed">{property.bestBedConfig}</span>
          <div className="perks-row">
            {property.hasFreeCancellation && (
              <span className="badge badge-success">
                <Check size={12} /> Free cancellation
              </span>
            )}
            {property.hasBreakfastIncluded && (
              <span className="badge badge-info">
                <Coffee size={12} /> Breakfast available
              </span>
            )}
            <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
              {property.propertyType}
            </span>
          </div>
        </div>
      </div>

      <div className="property-card-price-col">
        <div className="review-chip">
          <div className="review-chip-text">
            <div className="review-chip-label">{scoreLabel(property.reviewScore)}</div>
            <div className="review-chip-count tabular">
              {property.reviewCount} {property.reviewCount === 1 ? 'review' : 'reviews'}
            </div>
          </div>
          <div className="score-box tabular">{property.reviewScore.toFixed(1)}</div>
        </div>

        <div className="price-stack">
          <span className="price-meta tabular">
            {property.nights} {property.nights === 1 ? 'night' : 'nights'}, {property.roomsRequested}{' '}
            {property.roomsRequested === 1 ? 'room' : 'rooms'}
          </span>
          <div className="price-amount tabular">{formatMoney(property.startingSubtotalCents, currency, true)}</div>
          <span className="price-meta tabular">
            Avg {formatMoney(property.startingNightlyCents, currency, true)} / night + taxes
          </span>
          {property.roomsRemaining <= 3 && (
            <span className="scarcity-note">Only {property.roomsRemaining} left at this rate</span>
          )}
          <Link to={detailUrl} className="btn btn-primary" style={{ marginTop: 8, width: '100%' }}>
            See availability
          </Link>
        </div>
      </div>
    </article>
  );
}
