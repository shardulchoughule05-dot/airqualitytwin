import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Radio,
  Database,
  AlertTriangle,
  Menu,
  X,
  Home,
  Map as MapIcon,
  HeartPulse,
  BookOpen,
  Bell,
  LineChart,
  Cpu,
  BarChart3,
  Terminal,
  Siren,
  Download,
  ShieldCheck,
  Users,
  FlaskConical,
  Sliders,
  HardDrive,
  Settings,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTelemetry } from '../context/TelemetryContext';
import UserMenu from './UserMenu';

const ROLE_CONFIG = {
  viewer: {
    banner: 'Public air quality view',
    badgeLabel: 'Viewer',
    badgeClass: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
    accentText: 'text-emerald-400',
    accentBg: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40',
    headerBorder: 'border-emerald-900/60 bg-slate-950/85',
    sidebarBg: 'border-emerald-900/50 bg-slate-950/80',
    contentWrap: 'mx-auto max-w-6xl p-6 sm:p-8 space-y-6',
    pageBg: 'bg-slate-900',
    subtitle: 'Simple, clear air quality updates for Pune citizens',
    nav: [
      { to: '/viewer/home', label: 'Citizen Home', icon: Home },
      { to: '/viewer/zones', label: 'Zones', icon: MapIcon },
      { to: '/viewer/health-advice', label: 'Health Advice', icon: HeartPulse },
      { to: '/viewer/aqi-guide', label: 'AQI Guide', icon: BookOpen },
      { to: '/viewer/alerts', label: 'Alerts', icon: Bell },
    ],
  },
  analyst: {
    banner: 'Analytics workspace',
    badgeLabel: 'Analyst',
    badgeClass: 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300',
    accentText: 'text-cyan-400',
    accentBg: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/40',
    headerBorder: 'border-cyan-900/60 bg-slate-950/90',
    sidebarBg: 'border-cyan-900/40 bg-slate-950/90',
    contentWrap: 'mx-auto max-w-[1600px] p-4 space-y-4',
    pageBg: 'bg-slate-950/95',
    subtitle: 'Telemetry analytics, predictive modeling, and SQL diagnostics',
    nav: [
      { to: '/analyst/workspace', label: 'Analyst Workspace', icon: LineChart },
      { to: '/analyst/simulator', label: 'What-If Simulator', icon: Cpu },
      { to: '/analyst/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/analyst/labs', label: 'SQL & Index Lab', icon: Terminal },
      { to: '/analyst/alerts', label: 'Alert Center', icon: Siren },
      { to: '/analyst/export', label: 'Data Export', icon: Download },
    ],
  },
  admin: {
    banner: 'Administration console',
    badgeLabel: 'Admin',
    badgeClass: 'border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-violet-500/20 text-amber-200',
    accentText: 'text-amber-400',
    accentBg: 'bg-gradient-to-r from-amber-500/20 to-violet-500/20 text-amber-200 border-violet-500/50',
    headerBorder: 'border-violet-800/60 bg-slate-950/95',
    sidebarBg: 'border-violet-900/50 bg-slate-950',
    contentWrap: 'mx-auto max-w-[1600px] p-4 sm:p-5 space-y-4',
    pageBg: 'bg-[#0b0d18]',
    subtitle: 'System operations, database governance, triggers, and security control',
    nav: [
      { to: '/admin/console', label: 'Admin Console', icon: ShieldCheck },
      { to: '/admin/users', label: 'Users & Audit Log', icon: Users },
      { to: '/admin/labs', label: 'Transaction & Trigger Lab', icon: FlaskConical },
      { to: '/admin/simulator', label: 'Simulator Control', icon: Sliders },
      { to: '/admin/schema', label: 'Schema & Backup', icon: HardDrive },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
};

export default function RoleLayout() {
  const { user } = useAuth();
  const { isDbConnected, summary } = useTelemetry();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role = user?.role || 'viewer';
  const cfg = ROLE_CONFIG[role] || ROLE_CONFIG.viewer;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="px-4 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Radio className={`h-5 w-5 ${cfg.accentText} animate-pulse`} />
            <span className="text-base font-bold tracking-tight text-white">AURA-Twin</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${cfg.badgeClass}`}>
              {cfg.badgeLabel}
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              AQI {summary?.avg_city_aqi ?? '--'}
            </span>
          </div>
        </div>

        <nav className="p-3 space-y-1" aria-label={`${role} navigation`}>
          {cfg.nav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all border ${
                    isActive
                      ? `${cfg.accentBg} shadow-sm`
                      : 'border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-800/80 text-xs space-y-2">
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
            isDbConnected
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          }`}
        >
          {isDbConnected ? (
            <Database className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
          )}
          <span className="truncate">{isDbConnected ? 'MySQL Live Pipeline' : 'Pipeline Reconnecting'}</span>
        </div>
        <div className="text-[11px] text-slate-500 px-1">
          Pune Air Quality Digital Twin
        </div>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen ${cfg.pageBg} text-slate-200 flex`}>
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block w-64 shrink-0 border-r ${cfg.sidebarBg}`}>
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className={`relative z-10 w-64 border-r ${cfg.sidebarBg}`}>
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Role Banner Header */}
        <header className={`sticky top-0 z-30 border-b backdrop-blur px-4 sm:px-6 py-3 ${cfg.headerBorder}`}>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-lg border border-slate-700 bg-slate-800/70 p-2 text-slate-300 hover:text-white"
                aria-label="Open navigation"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${cfg.badgeClass}`}>
                    {cfg.badgeLabel}
                  </span>
                  <h1 className="text-base sm:text-lg font-bold text-white truncate">
                    {cfg.banner}
                  </h1>
                </div>
                <p className="text-xs text-slate-400 truncate hidden sm:block">{cfg.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <UserMenu />
            </div>
          </div>
        </header>

        <main className="flex-1">
          <div className={cfg.contentWrap}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
