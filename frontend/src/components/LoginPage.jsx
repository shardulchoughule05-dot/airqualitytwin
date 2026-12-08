/**
 * AURA-Twin: Login Page Component
 * Glassmorphism-style auth screen with animated background,
 * role descriptions, and real-time validation feedback.
 */

import React, { useState, useRef, useEffect } from 'react';
import { Radio, Eye, EyeOff, Loader2, AlertCircle, Shield, Database } from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export default function LoginPage({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const usernameRef = useRef(null);

  useEffect(() => {
    usernameRef.current?.focus();
  }, []);

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Username and password are required.');
      triggerShake();
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await res.json();

      if (!res.ok) {
        const msg = data?.detail || 'Login failed. Please check your credentials.';
        setError(msg);
        triggerShake();
        return;
      }

      onLoginSuccess(data.access_token, data.user);
    } catch (err) {
      setError('Cannot connect to AURA-Twin backend. Is the server running?');
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  const roleInfo = [
    { role: 'admin', icon: '🔑', color: 'text-rose-400', desc: 'Full access · User management · Audit log', password: 'Admin@123' },
    { role: 'analyst', icon: '📊', color: 'text-cyan-400', desc: 'Telemetry · Simulations · What-If models', password: 'Analyst@123' },
    { role: 'viewer', icon: '👁️', color: 'text-emerald-400', desc: 'Read-only · Live dashboard · Alerts', password: 'Viewer@123' },
  ];

  return (
    <div className="relative min-h-screen bg-slate-950 flex items-center justify-center overflow-hidden px-4">
      {/* Animated grid background */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(6,182,212,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(6,182,212,0.03)_1px,transparent_1px)] bg-[size:40px_40px]" />

      {/* Glowing orbs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        {/* Brand header */}
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 mb-4 shadow-lg shadow-cyan-500/10">
            <Radio className="h-8 w-8 text-cyan-400 animate-pulse" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            AURA-Twin
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            AI-Powered Air Quality Digital Twin · Pune
          </p>
          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium">
            <Database className="h-3 w-3" />
            MySQL 8.0 · FastAPI · Secured by JWT + bcrypt
          </div>
        </div>

        {/* Login card */}
        <div
          className={`rounded-2xl border border-slate-700/60 bg-slate-900/80 backdrop-blur-xl p-8 shadow-2xl shadow-black/50 transition-all ${shake ? 'animate-shake' : ''}`}
        >
          <div className="flex items-center gap-2 mb-6">
            <Shield className="h-5 w-5 text-cyan-400" />
            <h2 className="text-lg font-semibold text-white">Secure Sign In</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Username */}
            <div>
              <label htmlFor="login-username" className="block text-xs font-medium text-slate-400 mb-1.5">
                Username
              </label>
              <input
                id="login-username"
                ref={usernameRef}
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                placeholder="e.g. admin"
                className="w-full rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-all focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
              />
            </div>

            {/* Password */}
            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-400 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2.5 pr-10 text-sm text-white placeholder-slate-500 outline-none transition-all focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            {/* Submit */}
            <button
              id="login-submit-btn"
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-slate-950 transition-all shadow-lg shadow-cyan-500/25 mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Authenticating…
                </>
              ) : (
                'Sign In to Dashboard'
              )}
            </button>
          </form>
        </div>

        {/* Role reference */}
        <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <p className="text-xs text-slate-500 mb-3 font-medium uppercase tracking-widest">Demo Credentials</p>
          <div className="space-y-2">
            {roleInfo.map(({ role, icon, color, desc, password }) => (
              <button
                key={role}
                type="button"
                onClick={() => { setUsername(role); setPassword(password); }}
                className="w-full flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-800/40 px-3 py-2 text-left hover:bg-slate-800/80 hover:border-slate-700 transition-all group"
              >
                <span className="text-base">{icon}</span>
                <div className="min-w-0 flex-1">
                  <span className={`text-xs font-semibold ${color}`}>{role}</span>
                  <span className="text-xs text-slate-500 ml-2">/ {password}</span>
                  <p className="text-xs text-slate-500 truncate">{desc}</p>
                </div>
                <span className="text-xs text-slate-600 group-hover:text-slate-400 transition-colors">Fill ↗</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
