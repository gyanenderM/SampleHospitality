import { BedDouble, CalendarCheck2, Building2, Compass } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useCurrency } from '../context/CurrencyContext';
import type { CurrencyCode } from '../types/hospitality';

export function Navbar() {
  const { currency, setCurrency } = useCurrency();

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand-mark" id="nav-brand-logo">
          <span className="brand-icon">
            <BedDouble size={19} strokeWidth={2.2} />
          </span>
          <span>HavenStay</span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`} id="nav-stays">
            <Compass size={16} />
            <span>Stays</span>
          </NavLink>
          <NavLink
            to="/bookings"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            id="nav-bookings"
          >
            <CalendarCheck2 size={16} />
            <span>My Bookings</span>
          </NavLink>
          <NavLink
            to="/extranet"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            id="nav-extranet"
          >
            <Building2 size={16} />
            <span>Property Extranet</span>
          </NavLink>
          <select
            id="currency-selector"
            aria-label="Select display currency"
            className="currency-select"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
          >
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="INR">INR (₹)</option>
          </select>
        </nav>
      </div>
    </header>
  );
}
