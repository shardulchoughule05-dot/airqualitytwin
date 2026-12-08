import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { ROLE_HOME_PATH } from './services/api';
import LoginPage from './components/LoginPage';
import RoleLayout from './components/RoleLayout';
import AccessDeniedPage from './components/AccessDeniedPage';

// Viewer Pages
import ViewerHomePage from './pages/viewer/ViewerHomePage';
import ViewerZonesPage from './pages/viewer/ViewerZonesPage';
import ViewerHealthAdvicePage from './pages/viewer/ViewerHealthAdvicePage';
import ViewerAqiGuidePage from './pages/viewer/ViewerAqiGuidePage';
import ViewerAlertsPage from './pages/viewer/ViewerAlertsPage';

// Analyst Pages
import AnalystWorkspacePage from './pages/analyst/AnalystWorkspacePage';
import AnalystSimulatorPage from './pages/analyst/AnalystSimulatorPage';
import AnalystAnalyticsPage from './pages/analyst/AnalystAnalyticsPage';
import AnalystLabsPage from './pages/analyst/AnalystLabsPage';
import AnalystAlertsPage from './pages/analyst/AnalystAlertsPage';
import AnalystExportPage from './pages/analyst/AnalystExportPage';

// Admin Pages
import AdminConsolePage from './pages/admin/AdminConsolePage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminLabsPage from './pages/admin/AdminLabsPage';
import AdminSimulatorPage from './pages/admin/AdminSimulatorPage';
import AdminSchemaPage from './pages/admin/AdminSchemaPage';
import AdminSettingsPage from './pages/admin/AdminSettingsPage';

function RoleGuard({ allowedRoles, children }) {
  const { user } = useAuth();
  if (!user || !allowedRoles.includes(user.role)) {
    return <AccessDeniedPage requiredRoles={allowedRoles} />;
  }
  return children;
}

export default function App() {
  const { isAuthenticated, login, user } = useAuth();

  if (!isAuthenticated) {
    return <LoginPage onLoginSuccess={login} />;
  }

  const roleHome = ROLE_HOME_PATH[user?.role] || '/viewer/home';

  return (
    <Routes>
      <Route element={<RoleLayout />}>
        <Route path="/" element={<Navigate to={roleHome} replace />} />
        <Route path="/login" element={<Navigate to={roleHome} replace />} />

        {/* Viewer Routes */}
        <Route
          path="/viewer/home"
          element={<RoleGuard allowedRoles={['viewer', 'analyst', 'admin']}><ViewerHomePage /></RoleGuard>}
        />
        <Route
          path="/viewer/zones"
          element={<RoleGuard allowedRoles={['viewer', 'analyst', 'admin']}><ViewerZonesPage /></RoleGuard>}
        />
        <Route
          path="/viewer/health-advice"
          element={<RoleGuard allowedRoles={['viewer', 'analyst', 'admin']}><ViewerHealthAdvicePage /></RoleGuard>}
        />
        <Route
          path="/viewer/aqi-guide"
          element={<RoleGuard allowedRoles={['viewer', 'analyst', 'admin']}><ViewerAqiGuidePage /></RoleGuard>}
        />
        <Route
          path="/viewer/alerts"
          element={<RoleGuard allowedRoles={['viewer', 'analyst', 'admin']}><ViewerAlertsPage /></RoleGuard>}
        />

        {/* Analyst Routes */}
        <Route
          path="/analyst/workspace"
          element={<RoleGuard allowedRoles={['analyst', 'admin']}><AnalystWorkspacePage /></RoleGuard>}
        />
        <Route
          path="/analyst/simulator"
          element={<RoleGuard allowedRoles={['analyst', 'admin']}><AnalystSimulatorPage /></RoleGuard>}
        />
        <Route
          path="/analyst/analytics"
          element={<RoleGuard allowedRoles={['analyst', 'admin']}><AnalystAnalyticsPage /></RoleGuard>}
        />
        <Route
          path="/analyst/labs"
          element={<RoleGuard allowedRoles={['analyst', 'admin']}><AnalystLabsPage /></RoleGuard>}
        />
        <Route
          path="/analyst/alerts"
          element={<RoleGuard allowedRoles={['analyst', 'admin']}><AnalystAlertsPage /></RoleGuard>}
        />
        <Route
          path="/analyst/export"
          element={<RoleGuard allowedRoles={['analyst', 'admin']}><AnalystExportPage /></RoleGuard>}
        />

        {/* Admin Routes */}
        <Route
          path="/admin/console"
          element={<RoleGuard allowedRoles={['admin']}><AdminConsolePage /></RoleGuard>}
        />
        <Route
          path="/admin/users"
          element={<RoleGuard allowedRoles={['admin']}><AdminUsersPage /></RoleGuard>}
        />
        <Route
          path="/admin/labs"
          element={<RoleGuard allowedRoles={['admin']}><AdminLabsPage /></RoleGuard>}
        />
        <Route
          path="/admin/simulator"
          element={<RoleGuard allowedRoles={['admin']}><AdminSimulatorPage /></RoleGuard>}
        />
        <Route
          path="/admin/schema"
          element={<RoleGuard allowedRoles={['admin']}><AdminSchemaPage /></RoleGuard>}
        />
        <Route
          path="/admin/settings"
          element={<RoleGuard allowedRoles={['admin']}><AdminSettingsPage /></RoleGuard>}
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to={roleHome} replace />} />
      </Route>
    </Routes>
  );
}
