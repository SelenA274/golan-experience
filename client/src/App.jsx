import { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route, NavLink, Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useI18n } from './i18n.jsx';
import { api } from './api.js';
import FarmList from './pages/visitor/FarmList.jsx';
import FarmProfile from './pages/visitor/FarmProfile.jsx';
import BookingForm from './pages/visitor/BookingForm.jsx';
import BookingDone from './pages/visitor/BookingDone.jsx';
import MyBooking from './pages/visitor/MyBooking.jsx';
import Login from './pages/farmer/Login.jsx';
import Register from './pages/farmer/Register.jsx';
import Dashboard from './pages/farmer/Dashboard.jsx';
import FarmEdit from './pages/farmer/FarmEdit.jsx';
import Schedule from './pages/farmer/Schedule.jsx';
import Bookings from './pages/farmer/Bookings.jsx';
import AdminFarms from './pages/admin/AdminFarms.jsx';
import AdminKpis from './pages/admin/AdminKpis.jsx';

const Auth = createContext(null);
export const useAuth = () => useContext(Auth);

function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking
  useEffect(() => {
    if (!localStorage.getItem('token')) return setUser(null);
    api('/api/auth/me').then(setUser).catch(() => { localStorage.removeItem('token'); setUser(null); });
  }, []);
  const signIn = ({ token, user: u }) => { localStorage.setItem('token', token); setUser(u); };
  const signOut = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem('token');
    setUser(null);
  };
  return <Auth.Provider value={{ user, signIn, signOut }}>{children}</Auth.Provider>;
}

function RequireRole({ role, children }) {
  const { user } = useAuth();
  if (user === undefined) return null;
  if (!user || user.role !== role) return <Navigate to="/farmer/login" replace />;
  return children;
}

function Header() {
  const { t, toggle } = useI18n();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Visitor links ("Farms", "My booking") belong to the visitor site only:
  // hidden for a logged-in farmer/admin and on the farmer login/register pages.
  const staffArea = !!user || pathname.startsWith('/farmer') || pathname.startsWith('/admin');
  const home = user?.role === 'admin' ? '/admin' : user?.role === 'farmer' ? '/farmer' : '/';
  return (
    <header className="topbar">
      <Link to={home} className="brand">
        <span className="brand-mark">🍒</span>
        <span>
          <strong>Golan Experience</strong>
          <small>{t('tagline')}</small>
        </span>
      </Link>
      <nav className="nav">
        {!staffArea && <NavLink to="/" end>{t('nav_farms')}</NavLink>}
        {!staffArea && <NavLink to="/my-booking">{t('nav_my_booking')}</NavLink>}
        {!staffArea && <NavLink to="/farmer/login">{t('nav_farmer')}</NavLink>}
        {user?.role === 'farmer' && <NavLink to="/farmer" end>{t('nav_dashboard')}</NavLink>}
        {user?.role === 'farmer' && <NavLink to="/farmer/bookings">{t('go_bookings')}</NavLink>}
        {user?.role === 'admin' && <NavLink to="/admin" end>{t('admin_farms')}</NavLink>}
        {user?.role === 'admin' && <NavLink to="/admin/kpis">{t('admin_kpis')}</NavLink>}
        {!user && staffArea && <NavLink to="/">{t('back_to_site')}</NavLink>}
        {user && <button className="link-btn" onClick={async () => { await signOut(); navigate('/'); }}>{t('logout')}</button>}
        <button className="lang-btn" onClick={toggle} aria-label="language">{t('lang_switch')}</button>
      </nav>
    </header>
  );
}

export default function App() {
  const { t } = useI18n();
  return (
    <AuthProvider>
      <div className="demo-banner">{t('demo_banner')}</div>
      <Header />
      <main className="container">
        <Routes>
          <Route path="/" element={<FarmList />} />
          <Route path="/farms/:id" element={<FarmProfile />} />
          <Route path="/farms/:id/book" element={<BookingForm />} />
          <Route path="/booking-done" element={<BookingDone />} />
          <Route path="/my-booking" element={<MyBooking />} />
          <Route path="/farmer/login" element={<Login />} />
          <Route path="/farmer/register" element={<Register />} />
          <Route path="/farmer" element={<RequireRole role="farmer"><Dashboard /></RequireRole>} />
          <Route path="/farmer/farm" element={<RequireRole role="farmer"><FarmEdit /></RequireRole>} />
          <Route path="/farmer/schedule" element={<RequireRole role="farmer"><Schedule /></RequireRole>} />
          <Route path="/farmer/bookings" element={<RequireRole role="farmer"><Bookings /></RequireRole>} />
          <Route path="/admin" element={<RequireRole role="admin"><AdminFarms /></RequireRole>} />
          <Route path="/admin/kpis" element={<RequireRole role="admin"><AdminKpis /></RequireRole>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="footer">Golan Experience · Kinneret Academic College · Selen · Lana · Kinda</footer>
    </AuthProvider>
  );
}
