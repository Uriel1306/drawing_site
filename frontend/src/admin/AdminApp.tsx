import { Navigate, Route, Routes } from 'react-router';
import { Page } from '../layout/Page';
import { NotFoundPage } from '../pages/NotFoundPage';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/feedback';
import { LiveRegion } from '../ui/LiveRegion';
import { AdminLayout } from './AdminLayout';
import { ConfigPage } from './config/ConfigPage';
import { GalleryManager } from './gallery/GalleryManager';
import { LoginForm } from './LoginForm';
import { OrdersPage } from './orders/OrdersPage';
import { SessionProvider, useSession } from './session';

function LoginPage() {
  return (
    <>
      <Page title="כניסה לניהול" heading="כניסה לניהול" headingClassName="mx-auto max-w-sm pt-16 pb-6 text-3xl">
        <div className="mx-auto max-w-sm">
          <LoginForm />
        </div>
      </Page>
      <LiveRegion />
    </>
  );
}

/** No page is mounted, and so nothing is requested, before the server confirms the session. */
function Gate() {
  const { state, retry } = useSession();
  switch (state.kind) {
    case 'checking':
      return (
        <main id="main" aria-busy="true" className="page-gutter mx-auto max-w-sm pt-16">
          <Skeleton className="h-9 w-3/4" />
        </main>
      );
    case 'failed':
      return (
        <Page title="ניהול האתר" heading="אין חיבור לשרת" headingClassName="pt-16 pb-4 text-3xl">
          <p>בדקו את החיבור לאינטרנט ונסו שוב.</p>
          <Button className="mt-6" onClick={retry}>
            ניסיון נוסף
          </Button>
        </Page>
      );
    case 'out':
      return <LoginPage />;
    case 'in':
      return (
        <AdminLayout>
          <Routes>
            <Route path="/admin" element={<Navigate to="/admin/orders" replace />} />
            {/* One route for the list and an open order, so the list stays mounted. */}
            <Route path="/admin/orders/:id?" element={<OrdersPage />} />
            <Route path="/admin/config" element={<ConfigPage />} />
            <Route path="/admin/gallery" element={<GalleryManager />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AdminLayout>
      );
  }
}

export default function AdminApp() {
  return (
    <SessionProvider>
      <meta name="robots" content="noindex" />
      <Gate />
    </SessionProvider>
  );
}
