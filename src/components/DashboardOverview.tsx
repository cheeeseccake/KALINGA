import React from 'react';
import {
  ArrowRight,
  Compass,
  ShoppingBasket,
  AlertTriangle,
  Bell,
  UserCircle,
  Check,
  Wallet,
} from 'lucide-react';
import type { CitizenDashboardData, KalingaUser } from '../types/kalinga.ts';

interface DashboardOverviewProps {
  user: KalingaUser | null;
  dashboard: CitizenDashboardData | null;
  loading: boolean;
  onNavigate: (section: string) => void;
  onMarkRead: (id: number) => Promise<void>;
}

const ACTION_LABELS: Record<string, string> = {
  'user.role.auto_assigned': 'Citizen account initialized',
  'user.profile.updated': 'Updated profile and location preferences',
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  user,
  dashboard,
  loading,
  onNavigate,
  onMarkRead,
}) => {
  const roleLabels = user?.roles.map((r) => r.name).join(' · ') || 'Citizen';
  const completeness = dashboard?.profileCompleteness;
  const firstName = user?.displayName?.split(' ')[0] || 'Citizen';

  const quickModules = [
    {
      id: 'budget',
      title: 'Sahod & Budget',
      subtitle: 'Salary estimator, bills & savings',
      icon: Wallet,
    },
    {
      id: 'commute',
      title: 'Commute Survival',
      subtitle: 'Estimate daily and monthly fares',
      icon: Compass,
    },
    {
      id: 'presyo',
      title: 'Presyo Tracker',
      subtitle: 'Browse 9 essential categories',
      icon: ShoppingBasket,
    },
    {
      id: 'bantay',
      title: 'Bantay Bayan',
      subtitle: 'View verified national hotlines',
      icon: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Greeting & Profile Completeness */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-center lg:col-span-7">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#172033] sm:text-3xl">
            Welcome, {firstName}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Role: {roleLabels} · Private household records remain isolated to your account.
          </p>
          {user?.profile?.cityMunicipality && (
            <p className="mt-1 text-xs text-slate-500">
              Location: {[user.profile.barangay, user.profile.cityMunicipality, user.profile.province].filter(Boolean).join(', ')}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-semibold text-[#172033]">Profile completeness</p>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#173B70]">
              {loading ? '—' : `${completeness?.percentage ?? 0}%`}
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#173B70] transition-all duration-300"
              style={{ width: `${completeness?.percentage ?? 0}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {completeness && completeness.missingFields.length > 0
                ? `Missing: ${completeness.missingFields.slice(0, 3).join(', ')}${completeness.missingFields.length > 3 ? '...' : ''}`
                : completeness
                  ? 'All location preferences complete'
                  : 'Checking profile details'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Update profile
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards (Strictly real PostgreSQL counts) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Saved routes', value: dashboard?.counts.savedRoutes ?? 0, sub: 'Commute Survival', target: 'commute' },
          { label: 'Price submissions', value: dashboard?.counts.priceSubmissions ?? 0, sub: 'Presyo Tracker', target: 'presyo' },
          { label: 'Community reports', value: dashboard?.counts.communityReports ?? 0, sub: 'Bantay Bayan', target: 'bantay' },
          { label: 'Saved programs', value: dashboard?.counts.savedPrograms ?? 0, sub: 'Ayuda at Serbisyo', target: 'ayuda' },
          { label: 'Unread notices', value: dashboard?.counts.unreadNotifications ?? 0, sub: 'Notifications', target: 'notifications' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigate(card.target)}
            className="rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#2563EB]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
              {loading ? '—' : card.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
          </button>
        ))}
      </div>

      {/* Quick Module Launchers */}
      <div>
        <h2 className="font-display text-base font-semibold text-[#172033]">Quick Access</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onNavigate(mod.id)}
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-[#173B70]/40 hover:bg-slate-50/50"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#173B70]/8 text-[#173B70]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#172033] truncate">{mod.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{mod.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Notifications & Recent Account Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#173B70]" />
              <h2 className="font-display text-base font-semibold text-[#172033]">Recent Notifications</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              View all
            </button>
          </div>

          {loading ? (
            <div className="mt-4 space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-16 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : (dashboard?.recentNotifications.length ?? 0) === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-[#F7F9FC] p-6 text-center">
              <p className="text-sm font-medium text-[#172033]">You are all caught up</p>
              <p className="mt-1 text-xs text-slate-500">Account updates and verified local advisories will appear here.</p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {dashboard?.recentNotifications.map((notif) => (
                <li key={notif.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#172033]">
                      {notif.title}
                      {!notif.isRead && (
                        <span className="ml-2 text-xs font-medium text-[#2563EB]">· Unread</span>
                      )}
                    </p>
                    <p className="mt-0.5 text-sm leading-snug text-slate-600">{notif.body}</p>
                    <p className="mt-1 font-mono text-xs tabular-nums text-slate-400">
                      {formatDateTime(notif.createdAt)}
                    </p>
                  </div>
                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(notif.id)}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <UserCircle className="h-4 w-4 text-[#173B70]" />
              <h2 className="font-display text-base font-semibold text-[#172033]">Recent Activity</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Account settings
            </button>
          </div>

          {loading ? (
            <div className="mt-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : (dashboard?.recentActivity.length ?? 0) === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No recent account events recorded yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {dashboard?.recentActivity.map((item) => (
                <li key={item.id} className="py-3">
                  <p className="text-sm font-medium text-[#172033]">
                    {ACTION_LABELS[item.action] || item.action}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">
                    {formatDateTime(item.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Household Budget Categories Reference */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-[#172033]">
          Household Budget Categories
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Available categories for organizing income, household expenses, and savings goals in Sahod &amp; Budget.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(dashboard?.budgetCategories ?? []).map((cat) => (
                <tr key={cat.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-medium text-[#172033]">{cat.name}</td>
                  <td className="px-4 py-2.5 text-xs capitalize text-slate-500">{cat.type}</td>
                  <td className="px-4 py-2.5 text-slate-600">{cat.description || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
