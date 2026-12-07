import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { ConfigProvider } from '@/contexts/ConfigContext';
import { AppShell, type NavItem } from '@/components/AppShell';
import { RequireRole } from '@/components/RequireRole';
import { SyncEngine } from '@/components/SyncEngine';
import { FullScreenSpinner } from '@/components/ui';
import { ClipboardIcon, HomeIcon, MapIcon, SettingsIcon, UsersIcon, WrenchIcon } from '@/components/icons';
import Landing from '@/pages/Landing';
import Login from '@/pages/auth/Login';
import Setup from '@/pages/auth/Setup';

// Each page is its own chunk. Loaders are kept so a portal can fetch its pages in idle time,
// which makes the first tap on every tab instant instead of waiting on the network.
const AUDIT_PAGES = {
  AuditHome: () => import('@/pages/audit/AuditHome'),
  SubAreaStart: () => import('@/pages/audit/SubAreaStart'),
  AuditForm: () => import('@/pages/audit/AuditForm'),
  AuditDetail: () => import('@/pages/audit/AuditDetail'),
};
const ADMIN_PAGES = {
  AdminOverview: () => import('@/pages/admin/AdminOverview'),
  Audits: () => import('@/pages/admin/Audits'),
  AdminAuditDetail: () => import('@/pages/admin/AdminAuditDetail'),
  Actions: () => import('@/pages/admin/Actions'),
  ActionDetail: () => import('@/pages/admin/ActionDetail'),
  Areas: () => import('@/pages/admin/Areas'),
  SubAreaEditor: () => import('@/pages/admin/SubAreaEditor'),
  Settings: () => import('@/pages/admin/Settings'),
  Users: () => import('@/pages/admin/Users'),
};

const AuditHome = lazy(AUDIT_PAGES.AuditHome);
const SubAreaStart = lazy(AUDIT_PAGES.SubAreaStart);
const AuditForm = lazy(AUDIT_PAGES.AuditForm);
const AuditDetail = lazy(AUDIT_PAGES.AuditDetail);
const AdminOverview = lazy(ADMIN_PAGES.AdminOverview);
const Audits = lazy(ADMIN_PAGES.Audits);
const AdminAuditDetail = lazy(ADMIN_PAGES.AdminAuditDetail);
const Actions = lazy(ADMIN_PAGES.Actions);
const ActionDetail = lazy(ADMIN_PAGES.ActionDetail);
const Areas = lazy(ADMIN_PAGES.Areas);
const SubAreaEditor = lazy(ADMIN_PAGES.SubAreaEditor);
const Settings = lazy(ADMIN_PAGES.Settings);
const Users = lazy(ADMIN_PAGES.Users);

/** Fetches a portal's page chunks once the browser is idle. */
function Prefetch({ pages }: { pages: Record<string, () => Promise<unknown>> }) {
  useEffect(() => {
    const run = () => Object.values(pages).forEach((load) => void load().catch(() => undefined));
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(run, 1500);
    return () => clearTimeout(t);
  }, [pages]);
  return null;
}

const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: HomeIcon, end: true },
  { to: '/admin/audits', label: 'Audits', icon: ClipboardIcon },
  { to: '/admin/actions', label: 'Actions', icon: WrenchIcon },
  { to: '/admin/areas', label: 'Areas', icon: MapIcon },
  { to: '/admin/users', label: 'Users', icon: UsersIcon },
  { to: '/admin/settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true }}>
      <AuthProvider>
        <ConfigProvider>
          <SyncEngine />
          <Suspense fallback={<FullScreenSpinner />}>
            <Routes>
              <Route path="/" element={<Landing />} />

              <Route path="/audit/login" element={<Login key="audit" portal="audit" />} />
              <Route
                path="/audit/*"
                element={
                  <RequireRole portal="audit">
                    <AppShell portal="audit">
                      <Prefetch pages={AUDIT_PAGES} />
                      <Routes>
                        <Route index element={<AuditHome />} />
                        <Route path="sub-area/:subAreaId" element={<SubAreaStart />} />
                        <Route path="form/:draftId" element={<AuditForm />} />
                        <Route path="view/:auditId" element={<AuditDetail />} />
                        <Route path="*" element={<Navigate to="/audit" replace />} />
                      </Routes>
                    </AppShell>
                  </RequireRole>
                }
              />

              {/* The area owner/manager link was removed: owners and managers are names only. */}
              <Route path="/area/*" element={<Navigate to="/" replace />} />

              <Route path="/admin/login" element={<Login key="admin" portal="admin" />} />
              <Route path="/admin/setup" element={<Setup />} />
              <Route
                path="/admin/*"
                element={
                  <RequireRole portal="admin">
                    <AppShell portal="admin" nav={ADMIN_NAV}>
                      <Prefetch pages={ADMIN_PAGES} />
                      <Routes>
                        <Route index element={<AdminOverview />} />
                        <Route path="audits" element={<Audits />} />
                        <Route path="audits/:auditId" element={<AdminAuditDetail />} />
                        <Route path="actions" element={<Actions />} />
                        <Route path="actions/:actionId" element={<ActionDetail />} />
                        <Route path="areas" element={<Areas />} />
                        <Route path="areas/:subAreaId" element={<SubAreaEditor />} />
                        <Route path="settings" element={<Settings />} />
                        <Route path="users" element={<Users />} />
                        <Route path="*" element={<Navigate to="/admin" replace />} />
                      </Routes>
                    </AppShell>
                  </RequireRole>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ConfigProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
