import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Printer,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCurrency } from '../context/CurrencyContext';
import { api } from '../services/api';
import type { PriceQuote, PropertyDetailResponse, Reservation } from '../types/hospitality';
import {
  createIdempotencyKey,
  formatDateTime,
  formatMoney,
  formatShortDate,
  mealPlanLabel,
} from '../utils/format';

export function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const { currency } = useCurrency();

  const propertySlug = searchParams.get('propertySlug') ?? searchParams.get('propertyId') ?? '';
  const roomTypeId = searchParams.get('roomTypeId') ?? '';
  const ratePlanId = searchParams.get('ratePlanId') ?? '';
  const checkIn = searchParams.get('checkIn') ?? '';
  const checkOut = searchParams.get('checkOut') ?? '';
  const adults = Number(searchParams.get('adults') ?? 2);
  const children = Number(searchParams.get('children') ?? 0);
  const rooms = Number(searchParams.get('rooms') ?? 1);

  const idempotencyKey = useMemo(() => createIdempotencyKey(), []);

  const [detail, setDetail] = useState<PropertyDetailResponse | null>(null);
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);

  const [guestFullName, setGuestFullName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [bookingForOther, setBookingForOther] = useState(false);
  const [estimatedArrivalTime, setEstimatedArrivalTime] = useState('15:00 - 16:00');
  const [specialRequests, setSpecialRequests] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'pay_at_property' | 'demo_card_hold'>('pay_at_property');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);

  const selectedRoom = detail?.rooms.find((r) => r.id === roomTypeId);
  const selectedPlan = selectedRoom?.ratePlans.find((p) => p.id === ratePlanId);

  const fetchQuote = useCallback(
    async (promoCode: string | null) => {
      const res = await api.getQuote({
        roomTypeId,
        ratePlanId,
        checkIn,
        checkOut,
        rooms,
        adults,
        children,
        promoCode,
      });
      return res.quote;
    },
    [roomTypeId, ratePlanId, checkIn, checkOut, rooms, adults, children]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      if (!propertySlug || !roomTypeId || !ratePlanId || !checkIn || !checkOut) {
        setError('Missing reservation selection details. Please choose a room first.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const [propRes, quoteRes] = await Promise.all([
          api.getPropertyDetail(propertySlug, { checkIn, checkOut, adults, children, rooms }),
          fetchQuote(null),
        ]);
        if (!active) return;
        setDetail(propRes);
        setQuote(quoteRes);

        const plan = propRes.rooms
          .find((r) => r.id === roomTypeId)
          ?.ratePlans.find((p) => p.id === ratePlanId);
        if (plan && !plan.payAtPropertyAllowed) {
          setPaymentMethod('demo_card_hold');
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load booking quote.');
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [propertySlug, roomTypeId, ratePlanId, checkIn, checkOut, adults, children, rooms, fetchQuote]);

  const handleApplyPromo = async () => {
    setPromoError(null);
    const trimmed = promoInput.trim().toUpperCase();
    if (!trimmed) {
      setAppliedPromo(null);
      const q = await fetchQuote(null);
      setQuote(q);
      return;
    }
    try {
      const q = await fetchQuote(trimmed);
      setQuote(q);
      setAppliedPromo(trimmed);
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : 'Invalid promo code.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.createReservation(
        {
          roomTypeId,
          ratePlanId,
          checkIn,
          checkOut,
          rooms,
          adults,
          children,
          guestFullName,
          guestEmail,
          guestPhone,
          bookingForOther,
          estimatedArrivalTime,
          specialRequests,
          paymentMethod,
          promoCode: appliedPromo,
          cardNumber: cardNumber || undefined,
          cardExpiry: cardExpiry || undefined,
          cardCvv: cardCvv || undefined,
        },
        idempotencyKey
      );
      setConfirmed(res.reservation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete reservation.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmed) {
    return (
      <div className="container">
        <div className="voucher-card">
          <div className="voucher-header">
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 8, color: '#7de6bd', fontWeight: 700, fontSize: '0.88rem' }}>
                <CheckCircle2 size={18} />
                Reservation Confirmed
              </div>
              <h1>{confirmed.propertyName}</h1>
              <p style={{ margin: '6px 0 0', opacity: 0.85, fontSize: '0.92rem' }}>
                We have generated your confirmation voucher below. Save your code and PIN to modify or cancel anytime.
              </p>
            </div>
            <div className="voucher-codes tabular">
              <div style={{ fontSize: '0.72rem', opacity: 0.78, textTransform: 'uppercase' }}>Confirmation Code</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, letterSpacing: '0.04em' }}>
                {confirmed.confirmationCode}
              </div>
              <div style={{ fontSize: '0.82rem', marginTop: 6 }}>
                PIN: <strong>{confirmed.pinCode}</strong>
              </div>
            </div>
          </div>

          <div className="voucher-body">
            <div className="voucher-grid">
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Check-in
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{formatShortDate(confirmed.checkIn)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Check-out
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{formatShortDate(confirmed.checkOut)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Room & Rate Plan
                </div>
                <div style={{ fontWeight: 700 }}>{confirmed.roomTypeName}</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  {confirmed.ratePlanName} · {mealPlanLabel(confirmed.mealPlan)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Guest Details
                </div>
                <div style={{ fontWeight: 700 }}>{confirmed.guestFullName}</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  {confirmed.guestEmail} · {confirmed.guestPhone}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Occupancy
                </div>
                <div className="tabular">
                  {confirmed.rooms} room(s) · {confirmed.nights} night(s) · {confirmed.adults} adults
                  {confirmed.children > 0 ? `, ${confirmed.children} children` : ''}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                  Payment (Demo)
                </div>
                <div style={{ fontWeight: 600 }}>
                  {confirmed.paymentMethod === 'pay_at_property' ? 'Pay at property' : 'Demo card hold'} (
                  {confirmed.paymentStatus})
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Ref: {confirmed.paymentReference}</div>
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <div className="summary-row">
                <span>Room subtotal ({confirmed.rooms} × {confirmed.nights} nights)</span>
                <span className="tabular">{formatMoney(confirmed.roomSubtotalCents, currency)}</span>
              </div>
              {confirmed.discountCents > 0 && (
                <div className="summary-row discount">
                  <span>Promo discount ({confirmed.promoCode})</span>
                  <span className="tabular">−{formatMoney(confirmed.discountCents, currency)}</span>
                </div>
              )}
              <div className="summary-row">
                <span>VAT & occupancy taxes (12%)</span>
                <span className="tabular">{formatMoney(confirmed.taxesCents, currency)}</span>
              </div>
              <div className="summary-row">
                <span>City fee</span>
                <span className="tabular">{formatMoney(confirmed.cityFeeCents, currency)}</span>
              </div>
              <div className="summary-row total">
                <span>Total price</span>
                <span className="tabular">{formatMoney(confirmed.totalCents, currency)}</span>
              </div>
            </div>

            <div className="alert alert-info">
              <ShieldCheck size={18} />
              <div>
                <strong>Cancellation terms: </strong>
                {confirmed.isRefundable && confirmed.freeCancellationUntil
                  ? `Free cancellation until ${formatDateTime(confirmed.freeCancellationUntil)}.`
                  : 'This reservation is non-refundable.'}
              </div>
            </div>

            <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 22 }}>
              <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                <Printer size={16} /> Print voucher
              </button>
              <Link
                to={`/bookings?code=${encodeURIComponent(confirmed.confirmationCode)}&pin=${encodeURIComponent(
                  confirmed.pinCode
                )}`}
                className="btn btn-primary"
              >
                Manage booking
              </Link>
              <Link to="/" className="btn btn-ghost">
                Book another stay
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container" style={{ padding: '40px 20px' }}>
        <div className="skeleton-card" style={{ height: 320 }} />
      </div>
    );
  }

  if (error && !quote) {
    return (
      <div className="container" style={{ padding: '40px 20px' }}>
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
        <Link to="/" className="btn btn-primary">
          Return to search
        </Link>
      </div>
    );
  }

  return (
    <div className="container">
      <div style={{ marginTop: 22 }}>
        <Link to={`/properties/${propertySlug}`} className="btn btn-ghost btn-sm" style={{ paddingLeft: 0 }}>
          <ArrowLeft size={15} /> Back to property
        </Link>
        <h1 style={{ fontSize: '1.75rem', marginTop: 6 }}>Complete your reservation</h1>
      </div>

      <div className="checkout-layout">
        <form onSubmit={handleSubmit} className="panel-card">
          {error && (
            <div className="alert alert-error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <h2 style={{ fontSize: '1.15rem', marginBottom: 14 }}>Guest details</h2>
          <div className="form-grid" style={{ marginBottom: 22 }}>
            <div className="form-field full">
              <label className="form-label" htmlFor="guest-full-name">
                Full name *
              </label>
              <input
                id="guest-full-name"
                className="form-input"
                required
                minLength={2}
                placeholder="Jordan Patel"
                value={guestFullName}
                onChange={(e) => setGuestFullName(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="guest-email">
                Email address *
              </label>
              <input
                id="guest-email"
                type="email"
                className="form-input"
                required
                placeholder="jordan@example.com"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="guest-phone">
                Phone number *
              </label>
              <input
                id="guest-phone"
                type="tel"
                className="form-input"
                required
                minLength={6}
                placeholder="+1 415 555 0100"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="arrival-time">
                Estimated arrival time
              </label>
              <select
                id="arrival-time"
                className="form-select"
                value={estimatedArrivalTime}
                onChange={(e) => setEstimatedArrivalTime(e.target.value)}
              >
                <option>14:00 - 15:00</option>
                <option>15:00 - 16:00</option>
                <option>16:00 - 17:00</option>
                <option>17:00 - 18:00</option>
                <option>18:00 - 20:00</option>
                <option>20:00 - 22:00</option>
                <option>I don't know yet</option>
              </select>
            </div>

            <div className="form-field" style={{ justifyContent: 'center' }}>
              <label className="filter-check" style={{ marginTop: 22 }}>
                <input
                  type="checkbox"
                  checked={bookingForOther}
                  onChange={(e) => setBookingForOther(e.target.checked)}
                />
                <span>Booking for someone else</span>
              </label>
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="special-requests">
                Special requests (optional)
              </label>
              <textarea
                id="special-requests"
                className="form-textarea"
                placeholder="Quiet floor, airport transfer inquiry, crib, dietary notes..."
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
              />
            </div>
          </div>

          <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>Payment preference (demo mode)</h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0, marginBottom: 12 }}>
            No live payment credentials or card numbers are collected in this sample reservation application.
          </p>

          {selectedPlan?.payAtPropertyAllowed && (
            <label className={`payment-option${paymentMethod === 'pay_at_property' ? ' selected' : ''}`}>
              <input
                type="radio"
                name="paymentMethod"
                checked={paymentMethod === 'pay_at_property'}
                onChange={() => setPaymentMethod('pay_at_property')}
                style={{ marginTop: 3 }}
              />
              <div>
                <div style={{ fontWeight: 700 }}>Pay at the property</div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  No payment today. Settle directly at check-in or check-out.
                </div>
              </div>
            </label>
          )}

          <label className={`payment-option${paymentMethod === 'demo_card_hold' ? ' selected' : ''}`}>
            <input
              type="radio"
              name="paymentMethod"
              checked={paymentMethod === 'demo_card_hold'}
              onChange={() => setPaymentMethod('demo_card_hold')}
              style={{ marginTop: 3 }}
            />
            <div>
              <div style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CreditCard size={15} color="var(--primary)" /> Simulated card hold / prepayment
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Generates a mock payment authorization reference (`PAY-DEMO-XXXX`) to test refund flows.
              </div>
            </div>
          </label>

          {paymentMethod === 'demo_card_hold' && (
            <div className="form-grid" style={{ marginTop: 12, marginBottom: 8 }}>
              <div className="form-field full">
                <label className="form-label" htmlFor="card-number">
                  Card number
                </label>
                <input
                  id="card-number"
                  className="form-input tabular"
                  placeholder="4111 1111 1111 1111"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="card-expiry">
                  Expiry (MM/YY)
                </label>
                <input
                  id="card-expiry"
                  className="form-input tabular"
                  placeholder="12/28"
                  value={cardExpiry}
                  onChange={(e) => setCardExpiry(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="card-cvv">
                  CVV
                </label>
                <input
                  id="card-cvv"
                  className="form-input tabular"
                  placeholder="123"
                  value={cardCvv}
                  onChange={(e) => setCardCvv(e.target.value)}
                />
              </div>
            </div>
          )}

          <button
            id="confirm-booking-btn"
            type="submit"
            className="btn btn-primary btn-lg"
            style={{ width: '100%', marginTop: 18 }}
            disabled={submitting || !quote}
          >
            {submitting
              ? 'Confirming reservation…'
              : `Confirm booking · ${quote ? formatMoney(quote.totalCents, currency) : ''}`}
          </button>
        </form>

        <aside className="panel-card" style={{ position: 'sticky', top: 84 }}>
          {detail && selectedRoom && selectedPlan && quote && (
            <>
              <div style={{ display: 'flex', gap: 12, marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid var(--border)' }}>
                <img
                  src={selectedRoom.imageUrl}
                  alt={selectedRoom.name}
                  style={{ width: 92, height: 74, objectFit: 'cover', borderRadius: 8 }}
                />
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    {detail.property.city}, {detail.property.country}
                  </div>
                  <div style={{ fontWeight: 700, color: 'var(--navy)' }}>{detail.property.name}</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{selectedRoom.name}</div>
                </div>
              </div>

              <div className="summary-row">
                <span>Check-in</span>
                <strong className="tabular">{formatShortDate(checkIn)}</strong>
              </div>
              <div className="summary-row">
                <span>Check-out</span>
                <strong className="tabular">{formatShortDate(checkOut)}</strong>
              </div>
              <div className="summary-row">
                <span>Stay</span>
                <span className="tabular">
                  {quote.nights} nights · {quote.rooms} room(s) · {adults} adults
                </span>
              </div>
              <div className="summary-row" style={{ paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
                <span>Rate plan</span>
                <strong>{selectedPlan.name}</strong>
              </div>

              <div style={{ margin: '14px 0' }}>
                <div style={{ fontWeight: 600, fontSize: '0.84rem', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Tag size={14} color="var(--primary)" /> Promo code
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="promo-input"
                    className="form-input"
                    style={{ flex: 1, textTransform: 'uppercase' }}
                    placeholder="WELCOME10 / WEEKEND15"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                  />
                  <button type="button" id="apply-promo-btn" className="btn btn-secondary" onClick={handleApplyPromo}>
                    Apply
                  </button>
                </div>
                {promoError && (
                  <div style={{ color: 'var(--danger)', fontSize: '0.8rem', marginTop: 5 }}>{promoError}</div>
                )}
                {appliedPromo && (
                  <div style={{ color: 'var(--success)', fontSize: '0.8rem', marginTop: 5, fontWeight: 600 }}>
                    Code {appliedPromo} applied.
                  </div>
                )}
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase' }}>
                  Nightly breakdown (per room)
                </div>
                {quote.nightlyRates.map((n) => (
                  <div className="summary-row" key={n.date} style={{ padding: '4px 0', fontSize: '0.82rem' }}>
                    <span className="tabular">{formatShortDate(n.date)}</span>
                    <span className="tabular">{formatMoney(n.ratePlanNightlyCents, currency)}</span>
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid var(--border)', marginTop: 10, paddingTop: 10 }}>
                <div className="summary-row">
                  <span>Room subtotal</span>
                  <span className="tabular">{formatMoney(quote.roomSubtotalCents, currency)}</span>
                </div>
                {quote.promoDiscountCents > 0 && (
                  <div className="summary-row discount">
                    <span>Promo discount ({quote.promoCode})</span>
                    <span className="tabular">−{formatMoney(quote.promoDiscountCents, currency)}</span>
                  </div>
                )}
                <div className="summary-row">
                  <span>VAT & occupancy tax (12%)</span>
                  <span className="tabular">{formatMoney(quote.taxesCents, currency)}</span>
                </div>
                <div className="summary-row">
                  <span>City fee ($4.50/room/night)</span>
                  <span className="tabular">{formatMoney(quote.cityFeeCents, currency)}</span>
                </div>
                <div className="summary-row total">
                  <span>Total</span>
                  <span className="tabular">{formatMoney(quote.totalCents, currency)}</span>
                </div>
              </div>

              <div style={{ marginTop: 14, fontSize: '0.8rem', color: quote.isRefundable ? 'var(--success)' : 'var(--danger)', fontWeight: 600 }}>
                {quote.isRefundable && quote.freeCancellationUntil
                  ? `Free cancellation until ${formatDateTime(quote.freeCancellationUntil)}`
                  : 'Non-refundable rate plan'}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
