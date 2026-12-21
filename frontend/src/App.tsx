import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { CurrencyProvider } from './context/CurrencyContext';
import { CheckoutPage } from './pages/CheckoutPage';
import { ExtranetPage } from './pages/ExtranetPage';
import { HomePage } from './pages/HomePage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';

export function App() {
  return (
    <CurrencyProvider>
      <BrowserRouter>
        <div className="app-shell">
          <Navbar />
          <main className="app-main">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/properties/:idOrSlug" element={<PropertyDetailPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/bookings" element={<MyBookingsPage />} />
              <Route path="/extranet" element={<ExtranetPage />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </CurrencyProvider>
  );
}
