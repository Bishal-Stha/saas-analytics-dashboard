import { useState } from 'react';
import { api } from '../api.js';

const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASS = 'DemoPass123!';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const fillDemo = () => {
    setMode('login');
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASS);
    setError('');
  };

  const enterAsDemo = async () => {
    setMode('login');
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASS);
    setError('');
    setSubmitting(true);
    try {
      const data = await api.login({ email: DEMO_EMAIL, password: DEMO_PASS });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message || 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'register' && name.trim().length === 0) {
      setError('Please enter your name.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const data =
        mode === 'login'
          ? await api.login({ email: trimmedEmail, password })
          : await api.register({ name: name.trim(), email: trimmedEmail, password });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand-mark">
          <div className="brand-badge">P</div>
          <span>PulseCRM</span>
        </div>

        <h1 className="auth-title">
          {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
        </h1>
        <p className="auth-subtitle">
          Track local-business outreach leads with isolated accounts and live SQL analytics.
        </p>

        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="auth-name">Full name</label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                placeholder="Jordan Rivera"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting
              ? mode === 'login'
                ? 'Signing in…'
                : 'Creating account…'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        <div className="demo-box">
          <div className="demo-box-text">
            <strong>Demo workspace:</strong> Preloaded with 180 invented local-business leads
            across 6 months (<code>demo@example.com</code> / <code>DemoPass123!</code>).
          </div>
          <div className="demo-box-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={enterAsDemo}
              disabled={submitting}
            >
              {submitting ? 'Entering…' : 'Enter as Demo User'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={fillDemo}
              disabled={submitting}
            >
              Fill credentials
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
