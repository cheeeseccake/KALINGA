import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  UserCircle,
  Compass,
  ShoppingBasket,
  AlertTriangle,
  Landmark,
  Bell,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  ArrowLeft,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../providers/AuthProvider.tsx';
import { authFetch } from '../lib/firebase.ts';
import { readJsonResponse, readJsonSafely } from '../lib/http.ts';
import { DashboardOverview } from './DashboardOverview.tsx';
import { NotificationsPanel } from './NotificationsPanel.tsx';
import { ProfileSettingsPanel } from './ProfileSettingsPanel.tsx';
import { RoleGate } from './RoleGate.tsx';
import { SahodBudgetPanel } from './SahodBudgetPanel.tsx';
import { PresyoTrackerPanel } from './PresyoTrackerPanel.tsx';
import { CommuteSurvivalPanel } from './CommuteSurvivalPanel.tsx';
import { BantayBayanPanel } from './BantayBayanPanel.tsx';
import { AyudaFinderPanel } from './AyudaFinderPanel.tsx';
import { ModerationConsolePanel } from './ModerationConsolePanel.tsx';
import { AdminConsolePanel } from './AdminConsolePanel.tsx';
import type {
  ActivityLogItem,
  CitizenDashboardData,
  NotificationItem,
  PublicOverviewData,
} from '../types/kalinga.ts';

type WorkspaceSection =
  | 'overview'
  | 'profile'
  | 'budget'
  | 'commute'
  | 'presyo'
  | 'bantay'
  | 'ayuda'
  | 'notifications'
  | 'moderation'
  | 'admin';

interface CitizenWorkspaceProps {
  initialSection?: string;
  overview: PublicOverviewData | null;
  onBackHome: () => void;
  onToast: (tone: 'success' | 'error', text: string) => void;
}

const SECTION_LABELS: Record<WorkspaceSection, string> = {
  overview: 'Dashboard Overview',
  profile: 'Profile & Location',
  budget: 'Sahod & Budget',
  commute: 'Commute Survival',
  presyo: 'Presyo Tracker',
  bantay: 'Bantay Bayan',
  ayuda: 'Ayuda at Serbisyo',
  notifications: 'Notifications',
  moderation: 'Moderation Queue',
  admin: 'Administration',
};

export const CitizenWorkspace: React.FC<CitizenWorkspaceProps> = ({
  initialSection = 'overview',
  overview,
  onBackHome,
  onToast,
}) => {
  const { kalingaUser, signOut, refreshUser } = useAuth();
  const [section, setSection] = useState<WorkspaceSection>(
    (SECTION_LABELS[initialSection as WorkspaceSection] ? initialSection : 'overview') as WorkspaceSection,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<CitizenDashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(true);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  const [activity, setActivity] = useState<ActivityLogItem[]>([]);

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const dashRes = await authFetch('/api/v1/dashboard');
      if (dashRes.ok) {
        const data = await readJsonSafely<CitizenDashboardData>(dashRes);
        if (data) {
          setDashboard(data);
          setActivity(data.recentActivity ?? []);
        }
      }
    } catch (error) {
      console.error('Failed to load workspace dashboard:', error);
    } finally {
      setLoadingDash(false);
    }
  }, []);

  const loadNotifications = useCallback(async (filter: 'all' | 'unread') => {
    setLoadingNotifs(true);
    try {
      const res = await authFetch(`/api/v1/notifications?filter=${filter}`);
      if (res.ok) {
        const body = await readJsonSafely<{ notifications?: NotificationItem[] }>(res);
        setNotifications(body?.notifications ?? []);
      }
    } catch (error) {
      console.error('Failed to load notifications:', error);
    } finally {
      setLoadingNotifs(false);
    }
  }, []);

  const loadActivity = useCallback(async () => {
    try {
      const res = await authFetch('/api/v1/activity?limit=20');
      if (res.ok) {
        const body = await readJsonSafely<{ activity?: ActivityLogItem[] }>(res);
        setActivity(body?.activity ?? []);
      }
    } catch (error) {
      console.error('Failed to load activity:', error);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (section === 'notifications') {
      loadNotifications(notifFilter);
    }
    if (section === 'profile') {
      loadActivity();
    }
  }, [section, notifFilter, loadNotifications, loadActivity]);

  const handleSaveProfile = async (payload: {
    displayName: string;
    phone: string | null;
    region: string | null;
    province: string | null;
    cityMunicipality: string | null;
    barangay: string | null;
    preferredCommuteDays: number;
    notificationsEnabled: boolean;
  }) => {
    if (payload.displayName.length < 2) {
      onToast('error', 'Display name must be at least 2 characters.');
      return;
    }
    if (
      !Number.isInteger(payload.preferredCommuteDays) ||
      payload.preferredCommuteDays < 1 ||
      payload.preferredCommuteDays > 31
    ) {
      onToast('error', 'Preferred commuting days must be between 1 and 31.');
      return;
    }

    try {
      const response = await authFetch('/api/v1/user/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      await readJsonResponse(response, 'Unable to save profile.');
      await Promise.all([refreshUser(), loadDashboard(), loadActivity()]);
      onToast('success', 'Your profile and location preferences have been saved.');
    } catch (error) {
      onToast('error', error instanceof Error ? error.message : 'Failed to save profile.');
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      const res = await authFetch(`/api/v1/notifications/${id}/read`, { method: 'POST' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to update notification.');
      }
      await Promise.all([loadDashboard(), section === 'notifications' ? loadNotifications(notifFilter) : Promise.resolve()]);
      onToast('success', 'Notification marked as read.');
    } catch (error) {
      onToast('error', error instanceof Error ? error.message : 'Update failed.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await authFetch('/api/v1/notifications/read-all', { method: 'POST' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to mark notifications read.');
      }
      await Promise.all([loadDashboard(), loadNotifications(notifFilter)]);
      onToast('success', 'All notifications marked as read.');
    } catch (error) {
      onToast('error', error instanceof Error ? error.message : 'Update failed.');
    }
  };

  const handleDeleteNotification = async (id: number) => {
    try {
      const res = await authFetch(`/api/v1/notifications/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to delete notification.');
      }
      await Promise.all([loadDashboard(), loadNotifications(notifFilter)]);
      onToast('success', 'Notification removed.');
    } catch (error) {
      onToast('error', error instanceof Error ? error.message : 'Delete failed.');
    }
  };

  const unreadCount = dashboard?.counts.unreadNotifications ?? 0;

  const navItems: Array<{
    id: WorkspaceSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    group: string;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'Workspace' },
    { id: 'profile', label: 'Profile & Location', icon: UserCircle, group: 'Workspace' },
    { id: 'budget', label: 'Sahod & Budget', icon: Wallet, group: 'Modules' },
    { id: 'commute', label: 'Commute Survival', icon: Compass, group: 'Modules' },
    { id: 'presyo', label: 'Presyo Tracker', icon: ShoppingBasket, group: 'Modules' },
    { id: 'bantay', label: 'Bantay Bayan', icon: AlertTriangle, group: 'Modules' },
    { id: 'ayuda', label: 'Ayuda at Serbisyo', icon: Landmark, group: 'Modules' },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      group: 'Account',
      count: unreadCount > 0 ? unreadCount : undefined,
    },
    { id: 'moderation', label: 'Moderation Queue', icon: ShieldCheck, group: 'Protected Areas' },
    { id: 'admin', label: 'Administration', icon: Settings, group: 'Protected Areas' },
  ];

  const handleSelectNav = (id: string) => {
    if (SECTION_LABELS[id as WorkspaceSection]) {
      setSection(id as WorkspaceSection);
      setMobileMenuOpen(false);
    }
  };

  const handleSignOutClick = async () => {
    await signOut();
    onBackHome();
    onToast('success', 'You have been signed out safely.');
  };

  const roleLabels = kalingaUser?.roles.map((r) => r.name).join(' · ') || 'Citizen';

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#172033]">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#102A52]/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={onBackHome}
            className="font-display text-lg font-extrabold tracking-tight text-[#173B70]"
          >
            KALINGA
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {['Workspace', 'Modules', 'Account', 'Protected Areas'].map((groupName) => (
            <div key={groupName} className="mb-5">
              <p className="px-3 pb-1.5 text-xs font-medium text-slate-400">{groupName}</p>
              <div className="space-y-0.5">
                {navItems
                  .filter((item) => item.group === groupName)
                  .map((item) => {
                    const Icon = item.icon;
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectNav(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                          active
                            ? 'bg-[#173B70] text-white'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-[#172033]'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.count !== undefined && (
                          <span
                            className={`font-mono text-xs tabular-nums ${
                              active ? 'text-[#F5B942]' : 'font-semibold text-[#2563EB]'
                            }`}
                          >
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 min-w-0">
            <p className="truncate text-sm font-semibold text-[#172033]">{kalingaUser?.displayName}</p>
            <p className="truncate text-xs text-slate-500">{roleLabels}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onBackHome}
              className="flex h-9 w-full items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Public portal
            </button>
            <button
              type="button"
              onClick={handleSignOutClick}
              className="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline">KALINGA</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-[#172033]">{SECTION_LABELS[section]}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <button
              type="button"
              onClick={() => handleSelectNav('notifications')}
              aria-label="Open notifications"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#173B70]"
            >
              <Bell className="h-4 w-4" />
              <span className="font-mono tabular-nums">{unreadCount}</span>
            </button>
            <span className="hidden text-xs text-slate-500 sm:inline">{kalingaUser?.email}</span>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          {section === 'overview' && (
            <DashboardOverview
              user={kalingaUser}
              dashboard={dashboard}
              loading={loadingDash}
              onNavigate={handleSelectNav}
              onMarkRead={handleMarkRead}
            />
          )}

          {section === 'profile' && (
            <ProfileSettingsPanel
              user={kalingaUser}
              activity={activity}
              onSave={handleSaveProfile}
            />
          )}

          {section === 'budget' && <SahodBudgetPanel onToast={onToast} />}

          {section === 'commute' && (
            <CommuteSurvivalPanel
              modes={overview?.transportModes ?? []}
              defaultDays={kalingaUser?.profile?.preferredCommuteDays ?? 22}
              onToast={onToast}
            />
          )}

          {section === 'presyo' && (
            <PresyoTrackerPanel
              categories={overview?.commodityCategories ?? []}
              onToast={onToast}
            />
          )}

          {section === 'bantay' && (
            <BantayBayanPanel
              incidentCategories={overview?.incidentCategories ?? []}
              emergencyContacts={overview?.emergencyContacts ?? []}
              onToast={onToast}
            />
          )}

          {section === 'ayuda' && (
            <AyudaFinderPanel
              agencies={overview?.agencies ?? []}
              onToast={onToast}
              onSavedChange={loadDashboard}
            />
          )}

          {section === 'notifications' && (
            <NotificationsPanel
              notifications={notifications}
              loading={loadingNotifs}
              filter={notifFilter}
              onFilterChange={setNotifFilter}
              onMarkRead={handleMarkRead}
              onMarkAllRead={handleMarkAllRead}
              onDelete={handleDeleteNotification}
            />
          )}

          {section === 'moderation' && (
            <RoleGate
              allowedRoles={['moderator', 'administrator']}
              title="Moderation Queue"
              description="Review pending community price submissions and incident reports without accessing private household finances."
            >
              <ModerationConsolePanel onToast={onToast} />
            </RoleGate>
          )}

          {section === 'admin' && (
            <RoleGate
              allowedRoles={['administrator']}
              title="Administration"
              description="Manage platform users, role assignments, public catalogs, announcements, and audit logs."
            >
              <AdminConsolePanel
                agencies={overview?.agencies ?? []}
                incidentCategories={overview?.incidentCategories ?? []}
                onToast={onToast}
              />
            </RoleGate>
          )}
        </main>
      </div>
    </div>
  );
};
