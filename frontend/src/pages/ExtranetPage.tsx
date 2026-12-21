import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useCurrency } from '../context/CurrencyContext';
import { api } from '../services/api';
import type {
  AuditLogItem,
  ExtranetOverview,
  InventoryCalendarResponse,
  InventoryDay,
  Reservation,
} from '../types/hospitality';
import { formatDateTime, formatMoney, formatShortDate, statusBadgeLabel } from '../utils/format';

type Tab = 'reservations' | 'inventory' | 'audit';

export function ExtranetPage() {
  const { currency } = useCurrency();
  const [activeTab, setActiveTab] = useState<Tab>('reservations');

  const [properties, setProperties] = useState<Array<{ id: string; name: string; city: string; country: string }>>([]);
  const [selectedPropertyId, setSelectedPropertyId] = useState('ALL');
  const [calendarPropertyId, setCalendarPropertyId] = useState('prop_azure_cliff');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const [overview, setOverview] = useState<ExtranetOverview | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [calendar, setCalendar] = useState<InventoryCalendarResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit inventory day modal
  const [editingCell, setEditingCell] = useState<{
    roomTypeId: string;
    roomTypeName: string;
    day: InventoryDay;
  } | null>(null);
  const [editPriceDollars, setEditPriceDollars] = useState('0');
  const [editBlocked, setEditBlocked] = useState(0);
  const [editMinStay, setEditMinStay] = useState(1);
  const [editStopSell, setEditStopSell] = useState(false);
  const [editBusy, setEditBusy] = useState(false);

  useEffect(() => {
    api
      .getExtranetProperties()
      .then((res) => {
        setProperties(res.properties);
        if (res.properties.length > 0) {
          setCalendarPropertyId(res.properties[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [ov, resList] = await Promise.all([
        api.getExtranetOverview(selectedPropertyId),
        api.getExtranetReservations({
          propertyId: selectedPropertyId,
          status: statusFilter,
          search: searchTerm,
        }),
      ]);
      setOverview(ov);
      setReservations(resList.reservations);

      if (activeTab === 'inventory') {
        const cal = await api.getInventoryCalendar(calendarPropertyId, undefined, 8);
        setCalendar(cal);
      } else if (activeTab === 'audit') {
        const logs = await api.getAuditLogs(40);
        setAuditLogs(logs.logs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load extranet data.');
    }
  }, [selectedPropertyId, statusFilter, searchTerm, activeTab, calendarPropertyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleTransition = async (
    code: string,
    status: 'CHECKED_IN' | 'CHECKED_OUT' | 'NO_SHOW' | 'CANCELLED'
  ) => {
    setError(null);
    setNotice(null);
    try {
      await api.transitionReservationStatus(code, status);
      setNotice(`Reservation ${code} updated to ${statusBadgeLabel(status)}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const openCellEditor = (roomTypeId: string, roomTypeName: string, day: InventoryDay) => {
    setEditingCell({ roomTypeId, roomTypeName, day });
    setEditPriceDollars(String(Math.round(day.priceCents / 100)));
    setEditBlocked(day.blockedRooms);
    setEditMinStay(day.minStayNights);
    setEditStopSell(day.stopSell);
  };

  const saveCellEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell) return;
    setEditBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.updateInventoryDay({
        roomTypeId: editingCell.roomTypeId,
        stayDate: editingCell.day.date,
        priceCents: Math.max(1000, Math.round(Number(editPriceDollars) * 100)),
        blockedRooms: editBlocked,
        minStayNights: editMinStay,
        stopSell: editStopSell,
      });
      setEditingCell(null);
      setNotice(`Updated inventory & rate for ${editingCell.roomTypeName} on ${editingCell.day.date}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update inventory day.');
    } finally {
      setEditBusy(false);
    }
  };

  return (
    <div className="container" style={{ padding: '28px 20px 56px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
        <div>
          <h1 style={{ fontSize: '1.9rem' }}>Property Extranet</h1>
          <p style={{ color: 'var(--text-secondary)', margin: '4px 0 0' }}>
            Demo operations console for front-desk check-ins, room inventory blocks, dynamic rates, and audit trail.
            No login required.
          </p>
        </div>

        <select
          className="form-select"
          aria-label="Filter by property"
          value={selectedPropertyId}
          onChange={(e) => {
            setSelectedPropertyId(e.target.value);
            if (e.target.value !== 'ALL') {
              setCalendarPropertyId(e.target.value);
            }
          }}
        >
          <option value="ALL">All properties</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.city})
            </option>
          ))}
        </select>
      </div>

      {overview && (
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Active reservations</div>
            <div className="kpi-value tabular">{overview.activeReservations}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Net revenue</div>
            <div className="kpi-value tabular">{formatMoney(overview.confirmedRevenueCents, currency, true)}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Arrivals today</div>
            <div className="kpi-value tabular">{overview.arrivalsToday}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Departures today</div>
            <div className="kpi-value tabular">{overview.departuresToday}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">14-day occupancy</div>
            <div className="kpi-value tabular">{overview.occupancyRateNext14Days.toFixed(1)}%</div>
          </div>
        </div>
      )}

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
        </div>
      )}

      <div className="tabs-bar" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reservations'}
          className={`tab-btn${activeTab === 'reservations' ? ' active' : ''}`}
          onClick={() => setActiveTab('reservations')}
        >
          Reservations ({reservations.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'inventory'}
          className={`tab-btn${activeTab === 'inventory' ? ' active' : ''}`}
          onClick={() => setActiveTab('inventory')}
        >
          Inventory & Rate Calendar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'audit'}
          className={`tab-btn${activeTab === 'audit' ? ' active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          Audit Log
        </button>
      </div>

      {activeTab === 'reservations' && (
        <div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
            <input
              className="form-input"
              placeholder="Search code, guest name, or email..."
              style={{ minWidth: 260 }}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="MODIFIED">Modified</option>
              <option value="CHECKED_IN">Checked in</option>
              <option value="CHECKED_OUT">Checked out</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="NO_SHOW">No-show</option>
            </select>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code / PIN</th>
                  <th>Guest</th>
                  <th>Property & Room</th>
                  <th>Dates</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reservations.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                      No reservations match the current filter.
                    </td>
                  </tr>
                ) : (
                  reservations.map((r) => (
                    <tr key={r.id}>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        <strong>{r.confirmationCode}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>PIN {r.pinCode}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.guestFullName}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{r.guestEmail}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.propertyName}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {r.roomTypeName} · {r.rooms}rm
                        </div>
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        <div>
                          {r.checkIn} → {r.checkOut}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{r.nights} nights</div>
                      </td>
                      <td className="tabular" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {formatMoney(r.totalCents, currency)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span
                          className={`badge ${
                            r.status === 'CANCELLED' || r.status === 'NO_SHOW'
                              ? 'badge-danger'
                              : r.status === 'CHECKED_OUT'
                              ? 'badge-neutral'
                              : r.status === 'CHECKED_IN'
                              ? 'badge-info'
                              : 'badge-success'
                          }`}
                        >
                          {statusBadgeLabel(r.status)}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {(r.status === 'CONFIRMED' || r.status === 'MODIFIED') && (
                            <>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleTransition(r.confirmationCode, 'CHECKED_IN')}
                              >
                                Check in
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleTransition(r.confirmationCode, 'NO_SHOW')}
                              >
                                No-show
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleTransition(r.confirmationCode, 'CANCELLED')}
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {r.status === 'CHECKED_IN' && (
                            <button
                              type="button"
                              className="btn btn-navy btn-sm"
                              onClick={() => handleTransition(r.confirmationCode, 'CHECKED_OUT')}
                            >
                              Check out
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'inventory' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label htmlFor="calendar-property" style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                Property:
              </label>
              <select
                id="calendar-property"
                className="form-select"
                value={calendarPropertyId}
                onChange={(e) => setCalendarPropertyId(e.target.value)}
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Click any date cell to edit nightly rate, maintenance block, minimum stay, or stop-sell flag.
            </span>
          </div>

          {calendar && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ minWidth: 210 }}>Room Type</th>
                    {calendar.dates.map((d) => (
                      <th key={d} style={{ textAlign: 'center', minWidth: 102 }}>
                        {formatShortDate(d)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {calendar.rooms.map((room) => (
                    <tr key={room.roomTypeId}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{room.roomTypeName}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          Total rooms: {room.totalInventory}
                        </div>
                      </td>
                      {room.days.map((day) => (
                        <td
                          key={day.date}
                          className={`inv-cell${day.stopSell ? ' closed' : ''}`}
                          onClick={() => openCellEditor(room.roomTypeId, room.roomTypeName, day)}
                        >
                          <div className="tabular" style={{ fontWeight: 700 }}>
                            {formatMoney(day.priceCents, currency, true)}
                          </div>
                          <div
                            className="tabular"
                            style={{
                              fontSize: '0.76rem',
                              color: day.stopSell
                                ? 'var(--danger)'
                                : day.availableRooms <= 1
                                ? 'var(--warning)'
                                : 'var(--success)',
                              fontWeight: 600,
                            }}
                          >
                            {day.stopSell ? 'STOP SELL' : `${day.availableRooms}/${day.totalRooms} avail`}
                          </div>
                          {day.blockedRooms > 0 && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              {day.blockedRooms} blocked
                            </div>
                          )}
                          {day.minStayNights > 1 && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--navy)' }}>
                              Min {day.minStayNights}n
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Actor</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td>
                    <span className="badge badge-neutral">{log.action}</span>
                  </td>
                  <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                    {log.entityType}: <strong>{log.entityId}</strong>
                  </td>
                  <td style={{ textTransform: 'capitalize' }}>{log.actor}</td>
                  <td style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    {JSON.stringify(log.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editingCell && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit daily inventory">
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3>{editingCell.roomTypeName}</h3>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  {formatShortDate(editingCell.day.date)} · {editingCell.day.reservedRooms} reserved of{' '}
                  {editingCell.day.totalRooms}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingCell(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveCellEdit} className="form-grid">
              <div className="form-field">
                <label className="form-label">Nightly rate (USD)</label>
                <input
                  type="number"
                  min={10}
                  step={1}
                  className="form-input tabular"
                  value={editPriceDollars}
                  onChange={(e) => setEditPriceDollars(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label">Blocked rooms</label>
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, editingCell.day.totalRooms - editingCell.day.reservedRooms)}
                  className="form-input tabular"
                  value={editBlocked}
                  onChange={(e) => setEditBlocked(Number(e.target.value))}
                />
              </div>

              <div className="form-field">
                <label className="form-label">Minimum stay (nights)</label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  className="form-input tabular"
                  value={editMinStay}
                  onChange={(e) => setEditMinStay(Number(e.target.value))}
                />
              </div>

              <div className="form-field" style={{ justifyContent: 'center' }}>
                <label className="filter-check" style={{ marginTop: 22 }}>
                  <input
                    type="checkbox"
                    checked={editStopSell}
                    onChange={(e) => setEditStopSell(e.target.checked)}
                  />
                  <span style={{ color: editStopSell ? 'var(--danger)' : undefined, fontWeight: 600 }}>
                    Stop sell (close date)
                  </span>
                </label>
              </div>

              <div className="form-field full" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingCell(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={editBusy}>
                  {editBusy ? 'Saving…' : 'Save rate & inventory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
