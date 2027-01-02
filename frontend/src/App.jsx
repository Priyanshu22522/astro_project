import { lazy, Suspense } from 'react';
import { Link, Route, Routes } from 'react-router';
import PublicLayout from './layouts/PublicLayout';
import AccountLayout from './layouts/AccountLayout';
import ProtectedRoute from './components/shared/ProtectedRoute';
import { EmptyState, Spinner } from './components/ui/Primitives';

import HomePage from './pages/public/HomePage';
import AuthChoicePage from './pages/public/AuthChoicePage';
import LoginPage from './pages/public/LoginPage';
import RegisterPage from './pages/public/RegisterPage';
import PanditRegisterPage from './pages/public/PanditRegisterPage';
import ShopPage from './pages/public/ShopPage';
import ProductDetailPage from './pages/public/ProductDetailPage';
import PlansPage from './pages/public/PlansPage';
import AstrologersPage from './pages/public/AstrologersPage';

import PanditLayout from './layouts/PanditLayout';
import {
  PanditConsultationsPage,
  PanditEarningsPage,
  PanditOverviewPage,
  PanditProfilePage,
} from './pages/pandit/PanditDashboardPage';

import DashboardPage from './pages/account/DashboardPage';
import ProfilePage from './pages/account/ProfilePage';
import KundliPage from './pages/account/KundliPage';
import ChatPage from './pages/account/ChatPage';
import ReferralsPage from './pages/account/ReferralsPage';
import CheckoutPage from './pages/account/CheckoutPage';
import OrdersPage from './pages/account/OrdersPage';
import {
  BookingsPage,
  WishlistPage,
} from './pages/account/PlaceholderPages';

const AdminLayout = lazy(() => import('./layouts/AdminLayout'));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminPanditsPage = lazy(() => import('./pages/admin/AdminPanditsPage'));
const AdminPaymentsPage = lazy(() => import('./pages/admin/AdminPaymentsPage'));
const AdminSubscriptionsPage = lazy(() => import('./pages/admin/AdminSubscriptionsPage'));
const AdminWalletsPage = lazy(() => import('./pages/admin/AdminWalletsPage'));
const AdminConsultationsPage = lazy(() => import('./pages/admin/AdminConsultationsPage'));
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage'));
const AdminActivityLogsPage = lazy(() => import('./pages/admin/AdminActivityLogsPage'));

export default function App() {
  return (
    <Routes>
      {/* Public & Account routes share PublicLayout chrome */}
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="auth-choice" element={<AuthChoicePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="pandit/register" element={<PanditRegisterPage />} />
        <Route path="shop" element={<ShopPage />} />
        <Route path="shop/:slug" element={<ProductDetailPage />} />
        <Route path="plans" element={<PlansPage />} />
        <Route path="astrologers" element={<AstrologersPage />} />
        <Route path="cart" element={<CheckoutPage />} />
        <Route path="checkout" element={<CheckoutPage />} />
        <Route path="wishlist" element={<WishlistPage />} />

        {/* Customer-protected routes */}
        <Route element={<ProtectedRoute roles={['customer', 'admin', 'staff']} />}>
          <Route path="account" element={<AccountLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="kundli" element={<KundliPage />} />
            <Route path="chat" element={<ChatPage />} />
            <Route path="chat/:kundliId" element={<ChatPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="bookings" element={<BookingsPage />} />
            <Route path="subscriptions" element={<BookingsPage />} />
            <Route path="referrals" element={<ReferralsPage />} />
          </Route>
        </Route>

        {/* Pandit-protected routes */}
        <Route element={<ProtectedRoute roles={['pandit']} />}>
          <Route path="pandit" element={<PanditLayout />}>
            <Route index element={<PanditOverviewPage />} />
            <Route path="consultations" element={<PanditConsultationsPage />} />
            <Route path="earnings" element={<PanditEarningsPage />} />
            <Route path="profile" element={<PanditProfilePage />} />
          </Route>
        </Route>

        <Route
          path="*"
          element={
            <div className="max-w-xl mx-auto px-6 py-24">
              <EmptyState
                title="Page not found"
                description="This constellation isn’t on our map yet."
                action={
                  <Link to="/" className="btn-gold px-6 py-3 inline-block">
                    Return home
                  </Link>
                }
              />
            </div>
          }
        />
      </Route>

      {/* Dedicated Admin Login (public, role-verified server-side) */}
      <Route
        path="/admin/login"
        element={
          <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#0c0e13]"><Spinner label="Loading admin login…" /></div>}>
            <AdminLoginPage />
          </Suspense>
        }
      />

      {/* Lazy-loaded Admin routes */}
      <Route element={<ProtectedRoute roles={['admin', 'staff']} />}>
        <Route
          path="/admin"
          element={
            <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#0f1116]"><Spinner label="Loading admin console…" /></div>}>
              <AdminLayout />
            </Suspense>
          }
        >
          <Route index element={<Suspense fallback={<Spinner />}><AdminOverviewPage /></Suspense>} />
          <Route path="users" element={<Suspense fallback={<Spinner />}><AdminUsersPage /></Suspense>} />
          <Route path="pandits" element={<Suspense fallback={<Spinner />}><AdminPanditsPage /></Suspense>} />
          <Route path="payments" element={<Suspense fallback={<Spinner />}><AdminPaymentsPage /></Suspense>} />
          <Route path="subscriptions" element={<Suspense fallback={<Spinner />}><AdminSubscriptionsPage /></Suspense>} />
          <Route path="wallets" element={<Suspense fallback={<Spinner />}><AdminWalletsPage /></Suspense>} />
          <Route path="consultations" element={<Suspense fallback={<Spinner />}><AdminConsultationsPage /></Suspense>} />
          <Route path="analytics" element={<Suspense fallback={<Spinner />}><AdminAnalyticsPage /></Suspense>} />
          <Route path="logs" element={<Suspense fallback={<Spinner />}><AdminActivityLogsPage /></Suspense>} />
        </Route>
      </Route>
    </Routes>
  );
}
