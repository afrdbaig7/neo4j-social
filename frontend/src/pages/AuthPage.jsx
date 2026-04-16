import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/client';
import './AuthPage.css';

export default function AuthPage() {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/signup';
      const payload = mode === 'login'
        ? { email: form.email, password: form.password }
        : { name: form.name, email: form.email, password: form.password };

      const res = await api.post(endpoint, payload);
      login(res.data.token, res.data.user);
      navigate('/feed');
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  return (
    <div className="auth-page">
      <div className="auth-bg">
        <div className="auth-grid" />
        <div className="auth-glow" />
      </div>

      <div className="auth-card">
        {/* Header */}
        <div className="auth-logo">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
            <circle cx="20" cy="8" r="5" fill="var(--cyan)" />
            <circle cx="6" cy="32" r="5" fill="var(--cyan)" opacity="0.6" />
            <circle cx="34" cy="32" r="5" fill="var(--cyan)" opacity="0.6" />
            <line x1="20" y1="13" x2="6" y2="27" stroke="var(--cyan)" strokeWidth="2" opacity="0.4" />
            <line x1="20" y1="13" x2="34" y2="27" stroke="var(--cyan)" strokeWidth="2" opacity="0.4" />
            <line x1="11" y1="32" x2="29" y2="32" stroke="var(--cyan)" strokeWidth="2" opacity="0.25" />
          </svg>
          <h1>GraphSocial</h1>
          <p className="auth-subtitle mono">Social graph powered by Neo4j</p>
        </div>

        {/* Toggle */}
        <div className="auth-toggle">
          <button
            className={`toggle-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => { setMode('login'); setError(''); }}
          >
            Sign In
          </button>
          <button
            className={`toggle-btn ${mode === 'signup' ? 'active' : ''}`}
            onClick={() => { setMode('signup'); setError(''); }}
          >
            Sign Up
          </button>
        </div>

        {/* Form */}
        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <div className="form-group">
              <label className="form-label">Display Name</label>
              <input
                className="input"
                type="text"
                placeholder="Your name"
                value={form.name}
                onChange={update('name')}
                required
                autoFocus
              />
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Email</label>
            <input
              className="input"
              type="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={update('email')}
              required
              autoFocus={mode === 'login'}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <input
              className="input"
              type="password"
              placeholder={mode === 'signup' ? 'At least 6 characters' : '••••••••'}
              value={form.password}
              onChange={update('password')}
              required
              minLength={mode === 'signup' ? 6 : 1}
            />
          </div>

          {error && (
            <div className="auth-error">
              <span>⚠</span> {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-full btn-lg"
            disabled={loading}
          >
            {loading ? (
              <>
                <div className="spinner" style={{ width: 16, height: 16 }} />
                {mode === 'login' ? 'Signing in...' : 'Creating account...'}
              </>
            ) : (
              mode === 'login' ? 'Sign In →' : 'Create Account →'
            )}
          </button>
        </form>

        {/* Demo hint */}
        <div className="auth-hint">
          <span className="badge badge-cyan">NEO4J</span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 8 }}>
            All relationships stored as graph edges in Neo4j
          </span>
        </div>

        {/* Graph feature list */}
        <div className="auth-features">
          {[
            ['⬡', 'FOLLOWS graph — mutual followers'],
            ['◈', 'LIKED relationships — collaborative filtering'],
            ['⬢', 'Cypher-powered recommendations'],
          ].map(([icon, text]) => (
            <div key={text} className="auth-feature">
              <span style={{ color: 'var(--cyan)', fontSize: '1rem' }}>{icon}</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
