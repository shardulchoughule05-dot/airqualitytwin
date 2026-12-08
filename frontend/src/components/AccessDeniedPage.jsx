import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_HOME_PATH } from '../services/api';

export default function AccessDeniedPage({ requiredRoles = [] }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = user?.role || 'viewer';
  const homePath = ROLE_HOME_PATH[role] || '/viewer/home';

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-slate-950/90 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/15">
          <ShieldAlert className="h-7 w-7 text-rose-400" />
        </div>
        <h1 className="text-2xl font-bold text-white">Access Denied</h1>
        <p className="mt-2 text-sm text-slate-300">
          Your current role (<span className="font-semibold uppercase text-rose-300">{role}</span>) does not have permission to view this page.
        </p>
        {requiredRoles.length > 0 && (
          <p className="mt-1 text-xs text-slate-400">
            Required role: <span className="font-mono text-slate-200">{requiredRoles.join(', ')}</span>
          </p>
        )}
        <button
          onClick={() => navigate(homePath, { replace: true })}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-slate-800 border border-slate-600 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to {role} home
        </button>
      </div>
    </div>
  );
}
