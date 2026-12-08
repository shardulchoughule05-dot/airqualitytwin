import React from 'react';
import AdminUserPanel from '../../components/AdminUserPanel';

export default function AdminUsersPage() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white">User Management &amp; Security Audit Log</h2>
        <p className="text-xs text-slate-400">
          Manage RBAC roles, activate/deactivate accounts, and inspect audit trails recorded by MySQL triggers.
        </p>
      </div>
      <AdminUserPanel />
    </div>
  );
}
