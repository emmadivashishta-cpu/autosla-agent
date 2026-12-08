import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import BrandLogo from './components/BrandLogo.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';

function BootSplash({ fading }) {
  return (
    <div
      className={`fixed inset-0 z-50 bg-slate-950 flex flex-col items-center justify-center px-6 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center">
        {/* Subtle glowing ring behind logo */}
        <div className="absolute -inset-6 rounded-full bg-gradient-to-tr from-indigo-500/25 via-cyan-500/15 to-emerald-500/20 blur-2xl animate-pulse" />
        <div className="relative rounded-2xl border border-slate-800/80 bg-slate-900/60 px-7 py-5 shadow-2xl backdrop-blur">
          <BrandLogo size="lg" animated />
        </div>
      </div>

      <div className="mt-7 w-64 space-y-2.5 text-center">
        <div className="h-1.5 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 animate-autosla-progress" />
        </div>
        <p className="text-xs font-medium tracking-wide text-slate-400">
          Initializing Telemetry &amp; Policy Engine...
        </p>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-sm text-slate-400">
        Verifying session...
      </div>
    );
  }
  return user ? children : <Navigate to="/login" replace />;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [fadingSplash, setFadingSplash] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFadingSplash(true), 480);
    const hideTimer = setTimeout(() => setShowSplash(false), 740);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  return (
    <AuthProvider>
      {showSplash && <BootSplash fading={fadingSplash} />}
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
