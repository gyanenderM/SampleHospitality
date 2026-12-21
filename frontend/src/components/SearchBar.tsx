import { Calendar, MapPin, Search, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { addDaysIso } from '../utils/format';

export interface SearchFormValues {
  destination: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: number;
}

interface SearchBarProps {
  values: SearchFormValues;
  onChange: (next: SearchFormValues) => void;
  onSubmit: (values: SearchFormValues) => void;
  compact?: boolean;
  submitLabel?: string;
}

export function SearchBar({
  values,
  onChange,
  onSubmit,
  compact = false,
  submitLabel = 'Search',
}: SearchBarProps) {
  const [guestOpen, setGuestOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setGuestOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const updateField = <K extends keyof SearchFormValues>(key: K, value: SearchFormValues[K]) => {
    const next = { ...values, [key]: value };
    if (key === 'checkIn' && typeof value === 'string' && next.checkOut <= value) {
      next.checkOut = addDaysIso(value, 2);
    }
    onChange(next);
  };

  const guestSummary = `${values.adults} ${values.adults === 1 ? 'adult' : 'adults'} · ${values.children} ${
    values.children === 1 ? 'child' : 'children'
  } · ${values.rooms} ${values.rooms === 1 ? 'room' : 'rooms'}`;

  return (
    <form
      className={`search-bar${compact ? ' compact' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        setGuestOpen(false);
        onSubmit(values);
      }}
    >
      <label className="search-field" htmlFor="search-destination">
        <span className="search-field-label">
          <MapPin size={12} /> Destination or property
        </span>
        <input
          id="search-destination"
          type="text"
          placeholder="City, country, or hotel name"
          value={values.destination}
          onChange={(e) => updateField('destination', e.target.value)}
        />
      </label>

      <label className="search-field" htmlFor="search-checkin">
        <span className="search-field-label">
          <Calendar size={12} /> Check-in
        </span>
        <input
          id="search-checkin"
          type="date"
          min={today}
          value={values.checkIn}
          onChange={(e) => updateField('checkIn', e.target.value)}
          required
        />
      </label>

      <label className="search-field" htmlFor="search-checkout">
        <span className="search-field-label">
          <Calendar size={12} /> Check-out
        </span>
        <input
          id="search-checkout"
          type="date"
          min={addDaysIso(values.checkIn || today, 1)}
          value={values.checkOut}
          onChange={(e) => updateField('checkOut', e.target.value)}
          required
        />
      </label>

      <div className="search-field" ref={popoverRef}>
        <span className="search-field-label">
          <Users size={12} /> Guests & rooms
        </span>
        <button
          id="search-guests-trigger"
          type="button"
          className="guest-trigger"
          onClick={() => setGuestOpen((o) => !o)}
          aria-expanded={guestOpen}
        >
          {guestSummary}
        </button>

        {guestOpen && (
          <div className="guest-popover" role="dialog" aria-label="Select guests and rooms">
            <div className="stepper-row">
              <div>
                <div style={{ fontWeight: 600 }}>Adults</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Age 13+</div>
              </div>
              <div className="stepper-controls">
                <button
                  type="button"
                  className="stepper-btn"
                  disabled={values.adults <= 1}
                  onClick={() => updateField('adults', values.adults - 1)}
                >
                  −
                </button>
                <span className="tabular" style={{ minWidth: 18, textAlign: 'center', fontWeight: 600 }}>
                  {values.adults}
                </span>
                <button
                  type="button"
                  className="stepper-btn"
                  disabled={values.adults >= 16}
                  onClick={() => updateField('adults', values.adults + 1)}
                >
                  +
                </button>
              </div>
            </div>

            <div className="stepper-row">
              <div>
                <div style={{ fontWeight: 600 }}>Children</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Ages 0–12</div>
              </div>
              <div className="stepper-controls">
                <button
                  type="button"
                  className="stepper-btn"
                  disabled={values.children <= 0}
                  onClick={() => updateField('children', values.children - 1)}
                >
                  −
                </button>
                <span className="tabular" style={{ minWidth: 18, textAlign: 'center', fontWeight: 600 }}>
                  {values.children}
                </span>
                <button
                  type="button"
                  className="stepper-btn"
                  disabled={values.children >= 10}
                  onClick={() => updateField('children', values.children + 1)}
                >
                  +
                </button>
              </div>
            </div>

            <div className="stepper-row">
              <div>
                <div style={{ fontWeight: 600 }}>Rooms</div>
              </div>
              <div className="stepper-controls">
                <button
                  type="button"
                  className="stepper-btn"
                  disabled={values.rooms <= 1}
                  onClick={() => updateField('rooms', values.rooms - 1)}
                >
                  −
                </button>
                <span className="tabular" style={{ minWidth: 18, textAlign: 'center', fontWeight: 600 }}>
                  {values.rooms}
                </span>
                <button
                  type="button"
                  className="stepper-btn"
                  disabled={values.rooms >= 8}
                  onClick={() => updateField('rooms', values.rooms + 1)}
                >
                  +
                </button>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-navy btn-sm"
              style={{ width: '100%', marginTop: 12 }}
              onClick={() => setGuestOpen(false)}
            >
              Done
            </button>
          </div>
        )}
      </div>

      <button id="search-submit-btn" type="submit" className="btn btn-primary btn-lg search-submit">
        <Search size={17} />
        <span>{submitLabel}</span>
      </button>
    </form>
  );
}
