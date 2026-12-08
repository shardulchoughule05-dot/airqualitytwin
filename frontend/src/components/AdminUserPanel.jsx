/**
 * AURA-Twin: Admin User Management Panel
 * Visible only to admin role. Shows user table, allows role changes,
 * activate/deactivate, and displays security audit log.
 * Demonstrates RBAC + AFTER UPDATE trigger in auth_audit_log.
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, Shield, Clock, CheckCircle, XCircle,
  RefreshCw, ChevronDown, Loader2, Lock, Unlock
} from 'lucide-react';
import { authApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

const ROLE_OPTIONS = ['admin', 'analyst', 'viewer'];

const ROLE_BADGE = {
  admin:   'bg-rose-500/20 text-rose-300 border-rose-500/40',
  analyst: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  viewer:  'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
};

export default function AdminUserPanel() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [auditLog, setAuditLog] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'audit'
  const [updatingId, setUpdatingId] = useState(null);
  const [notification, setNotification] = useState(null);

  // Registration form state
  const [showRegForm, setShowRegForm] = useState(false);
  const [regData, setRegData] = useState({ username: '', password: '', role: 'viewer' });
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');

  // Search & Filter states
  const [userSearch, setUserSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSuccessFilter, setAuditSuccessFilter] = useState('all');

  const showNotif = (msg, type = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const data = await authApi.listUsers();
      setUsers(data);
    } catch (e) {
      showNotif('Failed to load users', 'error');
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const fetchAudit = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const params = { limit: 100 };
      if (auditSearch.trim()) params.search = auditSearch.trim();
      if (auditSuccessFilter !== 'all') params.success = auditSuccessFilter === 'true';
      const data = await authApi.getAuditLog(params);
      setAuditLog(data);
    } catch (e) {
      showNotif('Failed to load audit log', 'error');
    } finally {
      setLoadingAudit(false);
    }
  }, [auditSearch, auditSuccessFilter]);

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchUsers();
      fetchAudit();
    }
  }, [user, fetchUsers, fetchAudit]);

  const handleRoleChange = async (targetUserId, newRole) => {
    setUpdatingId(targetUserId);
    try {
      await authApi.updateUser(targetUserId, { role: newRole });
      await fetchUsers();
      await fetchAudit(); // Show new audit row from DB trigger
      showNotif(`Role updated → ${newRole}`);
    } catch (e) {
      showNotif(e?.response?.data?.detail || 'Update failed', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleToggleActive = async (targetUserId, currentlyActive) => {
    setUpdatingId(targetUserId);
    try {
      await authApi.updateUser(targetUserId, { is_active: !currentlyActive });
      await fetchUsers();
      await fetchAudit();
      showNotif(currentlyActive ? 'Account deactivated' : 'Account activated');
    } catch (e) {
      showNotif(e?.response?.data?.detail || 'Update failed', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setRegError('');
    if (!regData.username || !regData.password) {
      setRegError('Username and password required.');
      return;
    }
    setRegLoading(true);
    try {
      await authApi.registerUser(regData.username, regData.password, regData.role);
      setRegData({ username: '', password: '', role: 'viewer' });
      setShowRegForm(false);
      await fetchUsers();
      showNotif(`User '${regData.username}' created.`);
    } catch (e) {
      setRegError(e?.response?.data?.detail || 'Registration failed.');
    } finally {
      setRegLoading(false);
    }
  };

  if (user?.role !== 'admin') return null;

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/80 shadow-xl overflow-hidden">
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-rose-400" />
          <h3 className="text-sm font-bold text-white">Admin: User &amp; RBAC Management</h3>
          <span className="text-[10px] px-2 py-0.5 rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-300">
            Admin Only
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { fetchUsers(); fetchAudit(); }}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700 transition-all"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </button>
          <button
            onClick={() => setShowRegForm(!showRegForm)}
            className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-300 hover:bg-cyan-500/20 transition-all"
          >
            <Users className="h-3 w-3" /> New User
          </button>
        </div>
      </div>

      {/* Register Form (collapsible) */}
      {showRegForm && (
        <div className="border-b border-slate-800 bg-slate-800/30 px-5 py-4">
          <p className="text-xs font-semibold text-slate-300 mb-3">Register New User</p>
          <form onSubmit={handleRegister} className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[10px] text-slate-500 mb-1">Username</label>
              <input
                type="text"
                value={regData.username}
                onChange={(e) => setRegData({ ...regData, username: e.target.value })}
                placeholder="newuser"
                className="w-36 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-1">Password</label>
              <input
                type="password"
                value={regData.password}
                onChange={(e) => setRegData({ ...regData, password: e.target.value })}
                placeholder="min 6 chars"
                className="w-36 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-1">Role</label>
              <select
                value={regData.role}
                onChange={(e) => setRegData({ ...regData, role: e.target.value })}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-500"
              >
                {ROLE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <button
              type="submit"
              disabled={regLoading}
              className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-all"
            >
              {regLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              Create
            </button>
            {regError && <span className="text-xs text-rose-400">{regError}</span>}
          </form>
        </div>
      )}

      {/* Notification */}
      {notification && (
        <div className={`border-b px-5 py-2 text-xs ${notification.type === 'error' ? 'border-rose-800 bg-rose-900/20 text-rose-300' : 'border-emerald-800 bg-emerald-900/20 text-emerald-300'}`}>
          {notification.msg}
        </div>
      )}

      {/* Tab switcher */}
      <div className="flex border-b border-slate-800">
        {[
          { id: 'users', label: 'Users', icon: Users },
          { id: 'audit', label: 'Audit Log', icon: Clock },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex items-center gap-2 px-5 py-3 text-xs font-semibold transition-all ${
              activeTab === id
                ? 'border-b-2 border-cyan-500 text-cyan-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Users Table */}
      {activeTab === 'users' && (
        <div className="overflow-x-auto">
          <div className="border-b border-slate-800 px-5 py-3 flex items-center justify-between gap-3">
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by username or role…"
              className="w-64 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
            <span className="text-[11px] text-slate-400">{users.length} total users</span>
          </div>
          {loadingUsers ? (
            <div className="flex items-center justify-center py-8 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading users…
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-500 uppercase tracking-widest text-[10px]">
                  <th className="px-5 py-3 text-left">User</th>
                  <th className="px-5 py-3 text-left">Role</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">Last Login</th>
                  <th className="px-5 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {users
                  .filter((u) => {
                    const q = userSearch.trim().toLowerCase();
                    if (!q) return true;
                    return u.username.toLowerCase().includes(q) || u.role_name.toLowerCase().includes(q);
                  })
                  .map((u) => {
                  const isUpdating = updatingId === u.user_id;
                  const isSelf = u.username === user?.username;
                  return (
                    <tr key={u.user_id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-white">{u.username}</div>
                        <div className="text-slate-500 text-[10px]">ID #{u.user_id}</div>
                      </td>
                      <td className="px-5 py-3">
                        {isSelf ? (
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${ROLE_BADGE[u.role_name] || ''}`}>
                            {u.role_name}
                          </span>
                        ) : (
                          <select
                            value={u.role_name}
                            onChange={(e) => handleRoleChange(u.user_id, e.target.value)}
                            disabled={isUpdating}
                            className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-white outline-none focus:border-cyan-500 disabled:opacity-50"
                          >
                            {ROLE_OPTIONS.map(r => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {u.is_active ? (
                          <span className="flex items-center gap-1 text-emerald-400 text-[10px]">
                            <CheckCircle className="h-3 w-3" /> Active
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-rose-400 text-[10px]">
                            <XCircle className="h-3 w-3" /> Inactive
                          </span>
                        )}
                        {u.failed_attempts > 0 && (
                          <div className="text-yellow-500 text-[10px]">⚠ {u.failed_attempts} failed</div>
                        )}
                        {u.locked_until && (
                          <div className="text-rose-400 text-[10px] flex items-center gap-1">
                            <Lock className="h-2.5 w-2.5" /> Locked
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-400">
                        {u.last_login
                          ? new Date(u.last_login).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
                          : <span className="text-slate-600">Never</span>}
                      </td>
                      <td className="px-5 py-3">
                        {!isSelf && (
                          <button
                            onClick={() => handleToggleActive(u.user_id, u.is_active)}
                            disabled={isUpdating}
                            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-all disabled:opacity-50 ${
                              u.is_active
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            }`}
                          >
                            {isUpdating ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : u.is_active ? (
                              <><Lock className="h-3 w-3" /> Deactivate</>
                            ) : (
                              <><Unlock className="h-3 w-3" /> Activate</>
                            )}
                          </button>
                        )}
                        {isSelf && <span className="text-slate-600 text-[10px]">You</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Audit Log Table */}
      {activeTab === 'audit' && (
        <div className="overflow-x-auto">
          <div className="border-b border-slate-800 px-5 py-3 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search username, action, or IP…"
              className="w-64 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
            <select
              value={auditSuccessFilter}
              onChange={(e) => setAuditSuccessFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white outline-none focus:border-violet-500"
            >
              <option value="all">All Outcomes</option>
              <option value="true">Success Only</option>
              <option value="false">Failures Only</option>
            </select>
            <button
              onClick={fetchAudit}
              className="rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              Apply
            </button>
          </div>
          {loadingAudit ? (
            <div className="flex items-center justify-center py-8 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading audit log…
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-500 uppercase tracking-widest text-[10px]">
                  <th className="px-5 py-3 text-left">Timestamp</th>
                  <th className="px-5 py-3 text-left">Username</th>
                  <th className="px-5 py-3 text-left">Action</th>
                  <th className="px-5 py-3 text-left">Status</th>
                  <th className="px-5 py-3 text-left">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {auditLog.map((log) => (
                  <tr key={log.log_id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-5 py-2.5 text-slate-400 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'medium' })}
                    </td>
                    <td className="px-5 py-2.5 font-semibold text-white">{log.username_attempted}</td>
                    <td className="px-5 py-2.5">
                      <span className="font-mono text-cyan-300 text-[10px]">{log.action}</span>
                    </td>
                    <td className="px-5 py-2.5">
                      {log.success ? (
                        <span className="flex items-center gap-1 text-emerald-400 text-[10px]">
                          <CheckCircle className="h-3 w-3" /> OK
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-rose-400 text-[10px]">
                          <XCircle className="h-3 w-3" /> Failed
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-2.5 font-mono text-slate-500 text-[10px]">{log.ip_address}</td>
                  </tr>
                ))}
                {auditLog.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-500">No audit entries yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
