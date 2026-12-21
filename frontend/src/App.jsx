import { useEffect, useState } from 'react';
import { api, clearTokens, getStoredTokens, isDemoModeActive, saveTokens } from './api.js';
import AuthScreen from './components/AuthScreen.jsx';
import DashboardView from './components/DashboardView.jsx';
import LeadsView from './components/LeadsView.jsx';
import { DEFAULT_CATEGORIES, DEFAULT_STATUSES, getInitials } from './utils.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeView, setActiveView] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [statuses, setStatuses] = useState(DEFAULT_STATUSES);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      const { accessToken, refreshToken } = getStoredTokens();
      try {
        const meta = await api.getMeta();
        if (!cancelled && meta) {
          if (meta.categories?.length) setCategories(meta.categories);
          if (meta.statuses?.length) setStatuses(meta.statuses);
        }
      } catch {
        // Fallback defaults remain active if /meta is temporarily unreachable.
      }

      if (!accessToken && !refreshToken) {
        if (!cancelled) setCheckingAuth(false);
        return;
      }

      try {
        const me = await api.me();
        if (!cancelled) setUser(me);
      } catch {
        clearTokens();
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setCheckingAuth(false);
      }
    };

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthenticated = (tokenResponse) => {
    saveTokens(tokenResponse.access_token, tokenResponse.refresh_token);
    setUser(tokenResponse.user);
    setActiveView('dashboard');
    setRefreshKey((k) => k + 1);
  };

  const handleLogout = () => {
    clearTokens();
    setUser(null);
    setSidebarOpen(false);
  };

  const selectView = (view) => {
    setActiveView(view);
    setSidebarOpen(false);
  };

  if (checkingAuth) {
    return (
      <div className="auth-page">
        <div className="state-card" style={{ minWidth: 280 }}>
          <div className="spinner" />
          <h3>Loading PulseCRM…</h3>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="brand-mark">
          <div className="brand-badge">P</div>
          <span>PulseCRM</span>
        </div>

        <nav className="sidebar-nav">
          <button
            type="button"
            className={`nav-item ${activeView === 'dashboard' ? 'active' : ''}`}
            onClick={() => selectView('dashboard')}
          >
            <span aria-hidden="true">▤</span>
            <span>Dashboard</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === 'leads' ? 'active' : ''}`}
            onClick={() => selectView('leads')}
          >
            <span aria-hidden="true">◎</span>
            <span>Leads</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          {isDemoModeActive() && (
            <div className="demo-mode-pill" title="Data is persisted locally in your browser">
              <span className="demo-mode-dot" aria-hidden="true" />
              <span>Demo Mode (Browser Storage)</span>
            </div>
          )}
          <div className="user-chip">
            <div className="avatar">{getInitials(user.name)}</div>
            <div className="user-meta">
              <div className="user-name">{user.name}</div>
              <div className="user-email">{user.email}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm btn-full"
            style={{ background: 'rgba(255,255,255,0.08)', color: '#f8fafc', borderColor: 'rgba(255,255,255,0.16)' }}
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-btn"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label="Toggle navigation menu"
            >
              ☰
            </button>
            <h1 className="page-title">
              {activeView === 'dashboard' ? 'Analytics Dashboard' : 'Leads Management'}
            </h1>
            <span className="page-badge">
              {isDemoModeActive() ? 'Demo Mode (Browser Storage)' : 'Demo data only'}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setRefreshKey((k) => k + 1)}
          >
            Refresh
          </button>
        </header>

        <main className="content">
          {activeView === 'dashboard' ? (
            <DashboardView
              refreshKey={refreshKey}
              onGoToLeads={() => selectView('leads')}
            />
          ) : (
            <LeadsView
              categories={categories}
              statuses={statuses}
              onDataChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
