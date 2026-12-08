/**
 * AURA-Twin: User Menu Component
 * Displays current user, role badge, and logout button in the header.
 */

import React, { useState, useRef, useEffect } from 'react';
import { User, LogOut, Shield, ChevronDown, Key } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';

const ROLE_STYLES = {
  admin:   { badge: 'bg-amber-500/20 text-amber-300 border-violet-500/50',   icon: '🔑', label: 'Admin' },
  analyst: { badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',   icon: '📊', label: 'Analyst' },
  viewer:  { badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', icon: '👁️', label: 'Viewer' },
};

export default function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const role = user?.role || 'viewer';
  const style = ROLE_STYLES[role] || ROLE_STYLES.viewer;

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = async () => {
    try { await authApi.logout(); } catch { /* best-effort */ }
    logout();
  };

  if (!user) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        id="user-menu-btn"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-sm transition-all hover:bg-slate-700/80 hover:border-slate-600"
        aria-haspopup="true"
        aria-expanded={open}
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-500/20 border border-cyan-500/30">
          <User className="h-4 w-4 text-cyan-400" />
        </div>
        <div className="hidden sm:block text-left">
          <div className="text-xs font-semibold text-white leading-none">{user.username}</div>
          <div className={`text-[10px] mt-0.5 font-medium ${style.badge.split(' ').find(c => c.startsWith('text-'))}`}>
            {style.icon} {style.label}
          </div>
        </div>
        <ChevronDown className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/60 z-50 overflow-hidden animate-scaleUp">
          {/* User info */}
          <div className="px-4 py-3 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-500/20 border border-cyan-500/30">
                <span className="text-lg">{style.icon}</span>
              </div>
              <div>
                <div className="text-sm font-semibold text-white">{user.username}</div>
                <div className={`text-xs mt-0.5 px-1.5 py-0.5 rounded-full border inline-flex items-center ${style.badge}`}>
                  <Shield className="h-2.5 w-2.5 mr-1" />
                  {style.label}
                </div>
              </div>
            </div>
          </div>

          {/* Role capabilities */}
          <div className="px-4 py-2 border-b border-slate-800">
            <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-1.5">Access Level</p>
            {role === 'admin' && (
              <ul className="space-y-0.5 text-xs text-slate-400">
                <li className="flex items-center gap-1.5"><Key className="h-3 w-3 text-rose-400" /> Full system control</li>
                <li className="flex items-center gap-1.5"><Key className="h-3 w-3 text-rose-400" /> User management</li>
                <li className="flex items-center gap-1.5"><Key className="h-3 w-3 text-rose-400" /> Security audit log</li>
              </ul>
            )}
            {role === 'analyst' && (
              <ul className="space-y-0.5 text-xs text-slate-400">
                <li>📊 Telemetry &amp; simulations</li>
                <li>📊 What-If modelling</li>
                <li>📊 Historical trend analysis</li>
              </ul>
            )}
            {role === 'viewer' && (
              <ul className="space-y-0.5 text-xs text-slate-400">
                <li>👁️ Read-only dashboard</li>
                <li>👁️ Live AQI data</li>
                <li>👁️ Alert notifications</li>
              </ul>
            )}
          </div>

          {/* Actions */}
          <div className="p-2">
            <button
              id="logout-btn"
              onClick={handleLogout}
              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
