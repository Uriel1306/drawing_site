import { Route, Routes, useLocation } from 'react-router';
import { CartDrawer } from './cart/CartDrawer';
import { PaidNotice } from './checkout/PaidNotice';
import { useOpenOrderCheck } from './checkout/useOpenOrder';
import { Footer } from './layout/Footer';
import { Header } from './layout/Header';
import { entryState } from './overlay/useOverlay';
import { AccessibilityPage } from './pages/AccessibilityPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { FaqPage } from './pages/FaqPage';
import { GalleryPage } from './pages/GalleryPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { OrderPage } from './pages/OrderPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { LiveRegion } from './ui/LiveRegion';

export function App() {
  const location = useLocation();
  useOpenOrderCheck();
  // `/cart` is a drawer: the page it was opened from stays mounted behind it, or home on a direct visit.
  const page = location.pathname === '/cart' ? (entryState(location).background ?? '/') : location;

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-20 focus:bg-ink focus:p-3 focus:text-paper"
      >
        דילוג לתוכן
      </a>
      <Header />
      <PaidNotice />
      <Routes location={page}>
        <Route path="/" element={<HomePage />} />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/order" element={<OrderPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/order-confirmation" element={<OrderConfirmationPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/accessibility" element={<AccessibilityPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Footer />
      <CartDrawer />
      <LiveRegion />
    </>
  );
}
