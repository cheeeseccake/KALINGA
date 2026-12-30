import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { ActivityLogItem, KalingaUser } from '../types/kalinga.ts';

interface ProfileSettingsPanelProps {
  user: KalingaUser | null;
  activity: ActivityLogItem[];
  onSave: (payload: {
    displayName: string;
    phone: string | null;
    region: string | null;
    province: string | null;
    cityMunicipality: string | null;
    barangay: string | null;
    preferredCommuteDays: number;
    notificationsEnabled: boolean;
  }) => Promise<void>;
}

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

const ACTION_LABELS: Record<string, string> = {
  'user.role.auto_assigned': 'Citizen account initialized',
  'user.profile.updated': 'Updated profile and location preferences',
};

export const ProfileSettingsPanel: React.FC<ProfileSettingsPanelProps> = ({
  user,
  activity,
  onSave,
}) => {
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState(user?.profile?.phone ?? '');
  const [region, setRegion] = useState(user?.profile?.region ?? '');
  const [province, setProvince] = useState(user?.profile?.province ?? '');
  const [cityMunicipality, setCityMunicipality] = useState(user?.profile?.cityMunicipality ?? '');
  const [barangay, setBarangay] = useState(user?.profile?.barangay ?? '');
  const [preferredCommuteDays, setPreferredCommuteDays] = useState(
    String(user?.profile?.preferredCommuteDays ?? 22),
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    user?.profile?.notificationsEnabled ?? true,
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(user?.displayName ?? '');
    setPhone(user?.profile?.phone ?? '');
    setRegion(user?.profile?.region ?? '');
    setProvince(user?.profile?.province ?? '');
    setCityMunicipality(user?.profile?.cityMunicipality ?? '');
    setBarangay(user?.profile?.barangay ?? '');
    setPreferredCommuteDays(String(user?.profile?.preferredCommuteDays ?? 22));
    setNotificationsEnabled(user?.profile?.notificationsEnabled ?? true);
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        displayName: displayName.trim(),
        phone: phone.trim() || null,
        region: region.trim() || null,
        province: province.trim() || null,
        cityMunicipality: cityMunicipality.trim() || null,
        barangay: barangay.trim() || null,
        preferredCommuteDays: Number(preferredCommuteDays),
        notificationsEnabled,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Editable Profile Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 md:p-8 lg:col-span-7">
        <h1 className="font-display text-xl font-bold text-[#172033]">Profile & Location Preferences</h1>
        <p className="mt-1 text-sm text-slate-600">
          Saved directly to PostgreSQL. Your barangay and mobile number are never exposed in public reports.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="profile-name" className="text-sm font-medium text-[#172033]">
              Display name
            </label>
            <input
              id="profile-name"
              type="text"
              minLength={2}
              maxLength={120}
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="profile-email" className="text-sm font-medium text-[#172033]">
              Account email (verified via Google)
            </label>
            <input
              id="profile-email"
              type="email"
              value={user?.email ?? ''}
              disabled
              className="h-11 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500"
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="profile-phone" className="text-sm font-medium text-[#172033]">
              Mobile number (optional)
            </label>
            <input
              id="profile-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +63 9XX XXX XXXX"
              className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-region" className="text-sm font-medium text-[#172033]">
              Region
            </label>
            <input
              id="profile-region"
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="e.g. NCR"
              className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-province" className="text-sm font-medium text-[#172033]">
              Province
            </label>
            <input
              id="profile-province"
              type="text"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              placeholder="e.g. Metro Manila"
              className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-city" className="text-sm font-medium text-[#172033]">
              City / Municipality
            </label>
            <input
              id="profile-city"
              type="text"
              value={cityMunicipality}
              onChange={(e) => setCityMunicipality(e.target.value)}
              placeholder="e.g. Quezon City"
              className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-barangay" className="text-sm font-medium text-[#172033]">
              Barangay
            </label>
            <input
              id="profile-barangay"
              type="text"
              value={barangay}
              onChange={(e) => setBarangay(e.target.value)}
              placeholder="e.g. Diliman"
              className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-days" className="text-sm font-medium text-[#172033]">
              Default commuting days / month
            </label>
            <input
              id="profile-days"
              type="number"
              min="1"
              max="31"
              required
              value={preferredCommuteDays}
              onChange={(e) => setPreferredCommuteDays(e.target.value)}
              className="h-11 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2.5 self-end pb-2.5 text-sm text-[#172033]">
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#173B70] focus:ring-[#2563EB]"
            />
            Enable notifications
          </label>

          <div className="flex justify-end pt-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 items-center rounded-lg bg-[#173B70] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#102A52] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>

      {/* Read-Only Account Roles, Permissions & Activity */}
      <div className="space-y-6 lg:col-span-5">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#173B70]" />
            <h2 className="font-display text-base font-semibold text-[#172033]">Assigned Roles & Access</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Managed server-side via PostgreSQL RBAC tables.
          </p>
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
            <p className="text-sm font-semibold text-[#173B70]">
              {user?.roles.map((r) => r.name).join(' · ') || 'Citizen'}
            </p>
            <ul className="space-y-1 text-xs text-slate-600">
              {(user?.permissions ?? []).map((perm) => (
                <li key={perm} className="font-mono">
                  {perm}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-[#172033]">Account Activity Log</h2>
          <p className="mt-1 text-xs text-slate-500">
            Audit events performed by your account.
          </p>
          {activity.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No activity events yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {activity.slice(0, 8).map((item) => (
                <li key={item.id} className="py-2.5">
                  <p className="text-xs font-medium text-[#172033]">
                    {ACTION_LABELS[item.action] || item.action}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                    {formatDateTime(item.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
