import { AlertCircle, CheckCircle2, Edit3, Search, ShieldAlert, X, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrency } from '../context/CurrencyContext';
import { api } from '../services/api';
import type { ReservationLookupResponse } from '../types/hospitality';
import { formatDateTime, formatMoney, formatShortDate, mealPlanLabel, statusBadgeLabel } from '../utils/format';

export function MyBookingsPage() {
  const [searchParams] = useSearchParams();
  const { currency } = useCurrency();

  const [code, setCode] = useState(searchParams.get('code') ?? '');
  const [pin, setPin] = useState(searchParams.get('pin') ?? '');
  const [lookupResult, setLookupResult] = useState<ReservationLookupResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Modify modal
  const [showModifyModal, setShowModifyModal] = useState(false);
  const [modifyForm, setModifyForm] = useState({
    checkIn: '',
    checkOut: '',
    rooms: 1,
    estimatedArrivalTime: '',
    specialRequests: '',
  });
  const [modifyBusy, setModifyBusy] = useState(false);
  const [modifyError, setModifyError] = useState<string | null>(null);

  // Cancel modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Change of travel plans');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const fetchBooking = useCallback(async (c: string, p: string) => {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api.lookupReservation(c.trim().toUpperCase(), p.trim());
      setLookupResult(res);
      setModifyForm({
        checkIn: res.reservation.checkIn,
        checkOut: res.reservation.checkOut,
        rooms: res.reservation.rooms,
        estimatedArrivalTime: res.reservation.estimatedArrivalTime,
        specialRequests: res.reservation.specialRequests,
      });
    } catch (err) {
      setLookupResult(null);
      setError(err instanceof Error ? err.message : 'Unable to find reservation.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialCode = searchParams.get('code');
    const initialPin = searchParams.get('pin');
    if (initialCode && initialPin) {
      fetchBooking(initialCode, initialPin);
    }
  }, [searchParams, fetchBooking]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchBooking(code, pin);
  };

  const handleModifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupResult) return;
    setModifyBusy(true);
    setModifyError(null);
    try {
      const res = await api.modifyReservation(lookupResult.reservation.confirmationCode, {
        pinCode: pin.trim(),
        checkIn: modifyForm.checkIn,
        checkOut: modifyForm.checkOut,
        rooms: modifyForm.rooms,
        estimatedArrivalTime: modifyForm.estimatedArrivalTime,
        specialRequests: modifyForm.specialRequests,
      });
      setShowModifyModal(false);
      setMessage(
        res.priceDeltaCents === 0
          ? 'Reservation details updated.'
          : `Reservation updated! Price difference: ${res.priceDeltaCents > 0 ? '+' : ''}${formatMoney(
              res.priceDeltaCents,
              currency
            )}.`
      );
      await fetchBooking(lookupResult.reservation.confirmationCode, pin.trim());
    } catch (err) {
      setModifyError(err instanceof Error ? err.message : 'Unable to modify reservation.');
    } finally {
      setModifyBusy(false);
    }
  };

  const handleCancelSubmit = async () => {
    if (!lookupResult) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      const res = await api.cancelReservation(lookupResult.reservation.confirmationCode, {
        pinCode: pin.trim(),
        reason: cancelReason,
      });
      setShowCancelModal(false);
      setMessage(
        res.refundCents > 0
          ? `Reservation cancelled. Simulated refund issued: ${formatMoney(res.refundCents, currency)}.`
          : 'Reservation cancelled and room inventory released back to availability.'
      );
      await fetchBooking(lookupResult.reservation.confirmationCode, pin.trim());
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Unable to cancel reservation.');
    } finally {
      setCancelBusy(false);
    }
  };

  const r = lookupResult?.reservation;

  return (
    <div className="container" style={{ maxWidth: 920, padding: '32px 20px 56px' }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.9rem' }}>Manage your booking</h1>
        <p style={{ color: 'var(--text-secondary)', margin: '6px 0 0' }}>
          Enter your confirmation code and 4-digit PIN to view your receipt, modify dates, or cancel with instant
          inventory release.
        </p>
      </div>

      <div className="panel-card" style={{ marginBottom: 24 }}>
        <form
          onSubmit={handleLookupSubmit}
          style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr auto', gap: 12, alignItems: 'end' }}
        >
          <div className="form-field">
            <label className="form-label" htmlFor="lookup-code">
              Confirmation code
            </label>
            <input
              id="lookup-code"
              className="form-input"
              required
              placeholder="HS-DEMO01"
              style={{ textTransform: 'uppercase' }}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="lookup-pin">
              4-digit PIN
            </label>
            <input
              id="lookup-pin"
              className="form-input tabular"
              required
              maxLength={4}
              placeholder="4821"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
            />
          </div>

          <button id="lookup-submit-btn" type="submit" className="btn btn-primary" disabled={loading}>
            <Search size={16} />
            <span>{loading ? 'Searching…' : 'Find booking'}</span>
          </button>
        </form>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14, alignItems: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          <span>Try seeded demo booking:</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setCode('HS-DEMO01');
              setPin('4821');
              fetchBooking('HS-DEMO01', '4821');
            }}
          >
            HS-DEMO01 / PIN 4821
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setCode('HS-ARRIVE');
              setPin('7319');
              fetchBooking('HS-ARRIVE', '7319');
            }}
          >
            HS-ARRIVE / PIN 7319
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <span>{message}</span>
        </div>
      )}

      {r && lookupResult && (
        <div className="panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', paddingBottom: 18, borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                <span
                  className={`badge ${
                    r.status === 'CANCELLED' || r.status === 'NO_SHOW'
                      ? 'badge-danger'
                      : r.status === 'CHECKED_OUT'
                      ? 'badge-neutral'
                      : 'badge-success'
                  }`}
                >
                  {statusBadgeLabel(r.status)}
                </span>
                <span className="tabular" style={{ fontWeight: 700, color: 'var(--navy)' }}>
                  {r.confirmationCode}
                </span>
              </div>
              <h2 style={{ fontSize: '1.45rem' }}>{r.propertyName}</h2>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                {r.roomTypeName} · {r.ratePlanName} ({mealPlanLabel(r.mealPlan)})
              </div>
            </div>

            {lookupResult.cancellationEligibility.canCancel && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModifyModal(true)}>
                  <Edit3 size={15} /> Modify stay
                </button>
                <button type="button" className="btn btn-danger" onClick={() => setShowCancelModal(true)}>
                  <XCircle size={15} /> Cancel booking
                </button>
              </div>
            )}
          </div>

          <div className="voucher-grid" style={{ marginTop: 18 }}>
            <div>
              <div className="kpi-label">Check-in / Check-out</div>
              <div style={{ fontWeight: 700 }}>
                {formatShortDate(r.checkIn)} → {formatShortDate(r.checkOut)}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                {r.nights} nights · {r.rooms} room(s) · {r.adults} adults
                {r.children > 0 ? `, ${r.children} children` : ''}
              </div>
            </div>

            <div>
              <div className="kpi-label">Guest Contact</div>
              <div style={{ fontWeight: 700 }}>{r.guestFullName}</div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                {r.guestEmail} · {r.guestPhone}
              </div>
            </div>

            <div>
              <div className="kpi-label">Arrival & Requests</div>
              <div>ETA: {r.estimatedArrivalTime}</div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                {r.specialRequests || 'No special requests added'}
              </div>
            </div>

            <div>
              <div className="kpi-label">Cancellation Terms</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: r.isRefundable ? 'var(--success)' : 'var(--danger)' }}>
                {r.isRefundable && r.freeCancellationUntil
                  ? `Free cancellation until ${formatDateTime(r.freeCancellationUntil)}`
                  : 'Non-refundable rate'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Payment: {r.paymentMethod === 'pay_at_property' ? 'Pay at property' : 'Demo card hold'} ({r.paymentStatus})
              </div>
            </div>
          </div>

          <div>
            <div className="summary-row">
              <span>Room subtotal</span>
              <span className="tabular">{formatMoney(r.roomSubtotalCents, currency)}</span>
            </div>
            {r.discountCents > 0 && (
              <div className="summary-row discount">
                <span>Promo discount ({r.promoCode})</span>
                <span className="tabular">−{formatMoney(r.discountCents, currency)}</span>
              </div>
            )}
            <div className="summary-row">
              <span>Taxes (12%)</span>
              <span className="tabular">{formatMoney(r.taxesCents, currency)}</span>
            </div>
            <div className="summary-row">
              <span>City fee</span>
              <span className="tabular">{formatMoney(r.cityFeeCents, currency)}</span>
            </div>
            <div className="summary-row total">
              <span>Total</span>
              <span className="tabular">{formatMoney(r.totalCents, currency)}</span>
            </div>
            {r.refundCents > 0 && (
              <div className="summary-row discount" style={{ marginTop: 6 }}>
                <span>Refunded amount (demo)</span>
                <span className="tabular">{formatMoney(r.refundCents, currency)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {showModifyModal && r && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Modify reservation">
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3>Modify reservation {r.confirmationCode}</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowModifyModal(false)}>
                <X size={18} />
              </button>
            </div>
            {modifyError && (
              <div className="alert alert-error">
                <AlertCircle size={16} />
                <span>{modifyError}</span>
              </div>
            )}
            <form onSubmit={handleModifySubmit} className="form-grid">
              <div className="form-field">
                <label className="form-label">Check-in</label>
                <input
                  type="date"
                  className="form-input"
                  required
                  value={modifyForm.checkIn}
                  onChange={(e) => setModifyForm({ ...modifyForm, checkIn: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Check-out</label>
                <input
                  type="date"
                  className="form-input"
                  required
                  value={modifyForm.checkOut}
                  onChange={(e) => setModifyForm({ ...modifyForm, checkOut: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Rooms</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="form-input"
                  required
                  value={modifyForm.rooms}
                  onChange={(e) => setModifyForm({ ...modifyForm, rooms: Number(e.target.value) })}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Arrival time</label>
                <input
                  className="form-input"
                  value={modifyForm.estimatedArrivalTime}
                  onChange={(e) => setModifyForm({ ...modifyForm, estimatedArrivalTime: e.target.value })}
                />
              </div>
              <div className="form-field full">
                <label className="form-label">Special requests</label>
                <textarea
                  className="form-textarea"
                  value={modifyForm.specialRequests}
                  onChange={(e) => setModifyForm({ ...modifyForm, specialRequests: e.target.value })}
                />
              </div>
              <div className="form-field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModifyModal(false)}>
                  Keep current
                </button>
                <button type="submit" className="btn btn-primary" disabled={modifyBusy}>
                  {modifyBusy ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCancelModal && r && lookupResult && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Cancel reservation">
          <div className="modal-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--danger)', marginBottom: 10 }}>
              <ShieldAlert size={22} />
              <h3 style={{ color: 'var(--danger)' }}>Cancel reservation?</h3>
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: 0 }}>
              {lookupResult.cancellationEligibility.estimatedRefundCents > 0
                ? `You are within the free cancellation window. Estimated simulated refund: ${formatMoney(
                    lookupResult.cancellationEligibility.estimatedRefundCents,
                    currency
                  )}.`
                : r.paymentMethod === 'pay_at_property'
                ? 'No payment has been collected yet. Cancelling will immediately release your reserved rooms.'
                : 'This reservation is non-refundable or past its free cancellation deadline (refund: $0.00).'}
            </p>
            {cancelError && (
              <div className="alert alert-error">
                <AlertCircle size={16} />
                <span>{cancelError}</span>
              </div>
            )}
            <div className="form-field" style={{ marginBottom: 16 }}>
              <label className="form-label">Reason (optional)</label>
              <input
                className="form-input"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowCancelModal(false)}>
                Keep booking
              </button>
              <button type="button" className="btn btn-danger" disabled={cancelBusy} onClick={handleCancelSubmit}>
                {cancelBusy ? 'Cancelling…' : 'Confirm cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
