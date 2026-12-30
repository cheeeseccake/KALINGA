import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { useAuth } from '../providers/AuthProvider.tsx';
import { authFetch } from '../lib/firebase.ts';
import type {
  AdminAlertItem,
  AdminAuditLogItem,
  AdminOverviewData,
  AdminUserItem,
  AssistanceProgramItem,
  GovernmentAgency,
  IncidentCategory,
} from '../types/kalinga.ts';

interface AdminConsolePanelProps {
  agencies: GovernmentAgency[];
  incidentCategories: IncidentCategory[];
  onToast: (tone: 'success' | 'error', text: string) => void;
}

type AdminTab = 'overview' | 'users' | 'programs' | 'alerts' | 'audit';

function getSafeHttpUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const AdminConsolePanel: React.FC<AdminConsolePanelProps> = ({
  agencies,
  incidentCategories,
  onToast,
}) => {
  const { kalingaUser } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Users & roles state
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [draftRoles, setDraftRoles] = useState<Record<number, string[]>>({});
  const [savingUserId, setSavingUserId] = useState<number | null>(null);

  // Assistance programs CRUD state
  const [programs, setPrograms] = useState<AssistanceProgramItem[]>([]);
  const [loadingPrograms, setLoadingPrograms] = useState(false);
  const [editingProgramId, setEditingProgramId] = useState<number | null>(null);
  const [confirmDeleteProgramId, setConfirmDeleteProgramId] = useState<number | null>(null);
  const [savingProgram, setSavingProgram] = useState(false);
  const todayIso = new Date().toISOString().slice(0, 10);
  const [progForm, setProgForm] = useState({
    agencyId: String(agencies[0]?.id ?? ''),
    title: '',
    summary: '',
    eligibility: '',
    requirements: '',
    applicationInstructions: '',
    officialSourceUrl: '',
    deadlineNote: '',
    publicationStatus: 'draft' as 'draft' | 'published' | 'archived',
    lastVerifiedAt: todayIso,
  });

  // Emergency alerts state
  const [alerts, setAlerts] = useState<AdminAlertItem[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [savingAlert, setSavingAlert] = useState(false);
  const [alertForm, setAlertForm] = useState({
    categoryId: String(incidentCategories[0]?.id ?? ''),
    title: '',
    summary: '',
    affectedArea: '',
    severity: 'advisory' as 'advisory' | 'watch' | 'warning' | 'critical',
    officialSource: '',
    sourceUrl: '',
  });

  // Audit logs state
  const [logs, setLogs] = useState<AdminAuditLogItem[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    if (agencies.length > 0 && !progForm.agencyId) {
      setProgForm((prev) => ({ ...prev, agencyId: String(agencies[0].id) }));
    }
  }, [agencies, progForm.agencyId]);

  useEffect(() => {
    if (incidentCategories.length > 0 && !alertForm.categoryId) {
      setAlertForm((prev) => ({ ...prev, categoryId: String(incidentCategories[0].id) }));
    }
  }, [incidentCategories, alertForm.categoryId]);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/v1/admin/overview');
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load admin overview.');
      setOverview(body);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const qs = userSearch.trim() ? `?search=${encodeURIComponent(userSearch.trim())}` : '';
      const res = await authFetch(`/api/v1/admin/users${qs}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load users.');
      const list: AdminUserItem[] = body.users ?? [];
      setUsers(list);
      const nextDraft: Record<number, string[]> = {};
      for (const u of list) nextDraft[u.id] = u.roles.map((r) => r.slug);
      setDraftRoles(nextDraft);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load users.');
    } finally {
      setLoadingUsers(false);
    }
  }, [userSearch, onToast]);

  const loadPrograms = useCallback(async () => {
    setLoadingPrograms(true);
    try {
      const res = await authFetch('/api/v1/admin/assistance-programs');
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load assistance programs.');
      setPrograms(body.programs ?? []);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load assistance programs.');
    } finally {
      setLoadingPrograms(false);
    }
  }, [onToast]);

  const loadAlerts = useCallback(async () => {
    setLoadingAlerts(true);
    try {
      const res = await authFetch('/api/v1/admin/alerts');
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load emergency alerts.');
      setAlerts(body.alerts ?? []);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load alerts.');
    } finally {
      setLoadingAlerts(false);
    }
  }, [onToast]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const qs = logSearch.trim() ? `?search=${encodeURIComponent(logSearch.trim())}` : '';
      const res = await authFetch(`/api/v1/admin/audit-logs${qs}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load audit logs.');
      setLogs(body.logs ?? []);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load audit logs.');
    } finally {
      setLoadingLogs(false);
    }
  }, [logSearch, onToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'users') {
      const timer = window.setTimeout(loadUsers, 150);
      return () => window.clearTimeout(timer);
    }
    if (tab === 'programs') loadPrograms();
    if (tab === 'alerts') loadAlerts();
    if (tab === 'audit') {
      const timer = window.setTimeout(loadLogs, 150);
      return () => window.clearTimeout(timer);
    }
  }, [tab, loadUsers, loadPrograms, loadAlerts, loadLogs]);

  const handleToggleRole = (userId: number, slug: string) => {
    setDraftRoles((prev) => {
      const current = prev[userId] ?? [];
      const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];
      return { ...prev, [userId]: next };
    });
  };

  const handleSaveRoles = async (userId: number) => {
    const selected = draftRoles[userId] ?? [];
    if (selected.length === 0) {
      onToast('error', 'Each account must keep at least one assigned role.');
      return;
    }
    setSavingUserId(userId);
    try {
      const res = await authFetch(`/api/v1/admin/users/${userId}/roles`, {
        method: 'PUT',
        body: JSON.stringify({ roles: selected }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not update roles.');
      await loadUsers();
      onToast('success', 'User role assignments updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleToggleUserStatus = async (user: AdminUserItem) => {
    setSavingUserId(user.id);
    try {
      const res = await authFetch(`/api/v1/admin/users/${user.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not update account status.');
      await loadUsers();
      onToast('success', `Account ${user.isActive ? 'deactivated' : 'reactivated'}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingUserId(null);
    }
  };

  const resetProgForm = () => {
    setEditingProgramId(null);
    setProgForm({
      agencyId: String(agencies[0]?.id ?? ''),
      title: '',
      summary: '',
      eligibility: '',
      requirements: '',
      applicationInstructions: '',
      officialSourceUrl: '',
      deadlineNote: '',
      publicationStatus: 'draft',
      lastVerifiedAt: todayIso,
    });
  };

  const handleSubmitProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProgram(true);
    try {
      const payload = {
        agencyId: Number(progForm.agencyId),
        title: progForm.title.trim(),
        summary: progForm.summary.trim(),
        eligibility: progForm.eligibility.trim(),
        requirements: progForm.requirements.trim(),
        applicationInstructions: progForm.applicationInstructions.trim(),
        officialSourceUrl: progForm.officialSourceUrl.trim(),
        deadlineNote: progForm.deadlineNote.trim() || null,
        publicationStatus: progForm.publicationStatus,
        lastVerifiedAt: progForm.lastVerifiedAt,
      };
      const url = editingProgramId
        ? `/api/v1/admin/assistance-programs/${editingProgramId}`
        : '/api/v1/admin/assistance-programs';
      const method = editingProgramId ? 'PATCH' : 'POST';
      const res = await authFetch(url, { method, body: JSON.stringify(payload) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not save assistance program.');
      resetProgForm();
      await Promise.all([loadPrograms(), loadOverview()]);
      onToast('success', editingProgramId ? 'Assistance program updated.' : 'Assistance program saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingProgram(false);
    }
  };

  const handleEditProgram = (p: AssistanceProgramItem) => {
    setEditingProgramId(p.id);
    setProgForm({
      agencyId: String(p.agencyId),
      title: p.title,
      summary: p.summary,
      eligibility: p.eligibility,
      requirements: p.requirements,
      applicationInstructions: p.applicationInstructions,
      officialSourceUrl: p.officialSourceUrl,
      deadlineNote: p.deadlineNote ?? '',
      publicationStatus: p.publicationStatus ?? 'draft',
      lastVerifiedAt: p.lastVerifiedAt,
    });
  };

  const handleDeleteProgram = async (id: number) => {
    try {
      const res = await authFetch(`/api/v1/admin/assistance-programs/${id}`, { method: 'DELETE' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not delete program.');
      setConfirmDeleteProgramId(null);
      if (editingProgramId === id) resetProgForm();
      await Promise.all([loadPrograms(), loadOverview()]);
      onToast('success', 'Assistance program deleted.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handlePublishAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAlert(true);
    try {
      const res = await authFetch('/api/v1/admin/alerts', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: Number(alertForm.categoryId),
          title: alertForm.title.trim(),
          summary: alertForm.summary.trim(),
          affectedArea: alertForm.affectedArea.trim(),
          severity: alertForm.severity,
          officialSource: alertForm.officialSource.trim(),
          sourceUrl: alertForm.sourceUrl.trim() || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not publish alert.');
      setAlertForm({
        categoryId: String(incidentCategories[0]?.id ?? ''),
        title: '',
        summary: '',
        affectedArea: '',
        severity: 'advisory',
        officialSource: '',
        sourceUrl: '',
      });
      await Promise.all([loadAlerts(), loadOverview()]);
      onToast('success', 'Official emergency alert published.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setSavingAlert(false);
    }
  };

  const handleToggleAlertActive = async (alert: AdminAlertItem) => {
    try {
      const res = await authFetch(`/api/v1/admin/alerts/${alert.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !alert.isActive }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not update alert status.');
      await Promise.all([loadAlerts(), loadOverview()]);
      onToast('success', alert.isActive ? 'Alert archived.' : 'Alert reactivated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172033]">Administration</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage platform roles, verified assistance programs, official emergency advisories, and system audit records. Personal household budgets and salary records remain private to individual citizens.
        </p>
      </div>

      <div className="flex w-fit flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'users', label: 'Users & Roles' },
          { id: 'programs', label: 'Assistance Programs' },
          { id: 'alerts', label: 'Emergency Alerts' },
          { id: 'audit', label: 'Audit Logs' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as AdminTab)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === item.id ? 'bg-white text-[#173B70] shadow-xs' : 'text-slate-600 hover:text-[#172033]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {loadingOverview ? (
            <p className="text-sm text-slate-500">Loading platform summary...</p>
          ) : overview ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: 'Registered users', value: overview.usersCount, go: 'users' as AdminTab },
                { label: 'Pending prices', value: overview.pendingPriceSubmissions },
                { label: 'Pending reports', value: overview.pendingCommunityReports },
                { label: 'Active alerts', value: overview.activeAlertsCount ?? 0, go: 'alerts' as AdminTab },
                { label: 'Published ayuda', value: overview.publishedProgramsCount ?? 0, go: 'programs' as AdminTab },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">{stat.label}</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
                    {stat.value}
                  </p>
                  {stat.go && (
                    <button
                      type="button"
                      onClick={() => setTab(stat.go)}
                      className="mt-2 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Manage
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {/* USERS & ROLES */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name or email..."
              aria-label="Search registered users"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[#172033]">Account Directory</h2>
              <span className="font-mono text-xs tabular-nums text-slate-500">{users.length}</span>
            </div>

            {loadingUsers ? (
              <p className="p-8 text-center text-sm text-slate-500">Loading users...</p>
            ) : users.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No users matched your search.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = kalingaUser?.id === u.id;
                  const busy = savingUserId === u.id;
                  const selectedSlugs = draftRoles[u.id] ?? [];
                  return (
                    <div key={u.id} className="space-y-3 px-5 py-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#172033]">
                            {u.displayName}
                            {isSelf ? <span className="ml-1.5 text-xs font-normal text-slate-500">(You)</span> : null}
                          </p>
                          <p className="text-xs text-slate-500">
                            {u.email} · {u.isActive ? 'Active' : 'Deactivated'}
                            {u.lastLoginAt ? ` · Last sign-in ${u.lastLoginAt.slice(0, 10)}` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={busy || isSelf}
                          onClick={() => handleToggleUserStatus(u)}
                          className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {u.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-3">
                          {(overview?.roles ?? []).map((role) => {
                            const checked = selectedSlugs.includes(role.slug);
                            const lockedSelfAdmin = isSelf && role.slug === 'administrator';
                            return (
                              <label key={role.slug} className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={lockedSelfAdmin || busy}
                                  onChange={() => handleToggleRole(u.id, role.slug)}
                                  className="h-4 w-4 rounded border-slate-300 text-[#173B70]"
                                />
                                {role.name}
                              </label>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveRoles(u.id)}
                          className="h-8 rounded-lg bg-[#173B70] px-3 text-xs font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
                        >
                          {busy ? 'Saving...' : 'Save roles'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ASSISTANCE PROGRAMS CRUD */}
      {tab === 'programs' && (
        <div className="space-y-6">
          <form onSubmit={handleSubmitProgram} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#172033]">
                {editingProgramId ? 'Edit Assistance Program' : 'Add Verified Assistance Program'}
              </h2>
              {editingProgramId && (
                <button
                  type="button"
                  onClick={resetProgForm}
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="adm-prog-agency" className="text-xs font-medium text-[#172033]">Agency</label>
                <select
                  id="adm-prog-agency"
                  value={progForm.agencyId}
                  onChange={(e) => setProgForm((p) => ({ ...p, agencyId: e.target.value }))}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  {agencies.map((a) => (
                    <option key={a.id} value={a.id}>{a.acronym} — {a.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="adm-prog-title" className="text-xs font-medium text-[#172033]">Program Title</label>
                <input
                  id="adm-prog-title"
                  type="text"
                  required
                  minLength={3}
                  value={progForm.title}
                  onChange={(e) => setProgForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Official program name"
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1 sm:col-span-2">
                <label htmlFor="adm-prog-summary" className="text-xs font-medium text-[#172033]">Summary</label>
                <textarea
                  id="adm-prog-summary"
                  required
                  minLength={10}
                  rows={2}
                  value={progForm.summary}
                  onChange={(e) => setProgForm((p) => ({ ...p, summary: e.target.value }))}
                  className="rounded-lg border border-slate-300 p-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="adm-prog-elig" className="text-xs font-medium text-[#172033]">Eligibility</label>
                <textarea
                  id="adm-prog-elig"
                  required
                  minLength={5}
                  rows={2}
                  value={progForm.eligibility}
                  onChange={(e) => setProgForm((p) => ({ ...p, eligibility: e.target.value }))}
                  className="rounded-lg border border-slate-300 p-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="adm-prog-req" className="text-xs font-medium text-[#172033]">Requirements</label>
                <textarea
                  id="adm-prog-req"
                  required
                  minLength={5}
                  rows={2}
                  value={progForm.requirements}
                  onChange={(e) => setProgForm((p) => ({ ...p, requirements: e.target.value }))}
                  className="rounded-lg border border-slate-300 p-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1 sm:col-span-2">
                <label htmlFor="adm-prog-steps" className="text-xs font-medium text-[#172033]">Application Instructions</label>
                <textarea
                  id="adm-prog-steps"
                  required
                  minLength={5}
                  rows={2}
                  value={progForm.applicationInstructions}
                  onChange={(e) => setProgForm((p) => ({ ...p, applicationInstructions: e.target.value }))}
                  className="rounded-lg border border-slate-300 p-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="adm-prog-url" className="text-xs font-medium text-[#172033]">Official Source URL</label>
                <input
                  id="adm-prog-url"
                  type="url"
                  required
                  value={progForm.officialSourceUrl}
                  onChange={(e) => setProgForm((p) => ({ ...p, officialSourceUrl: e.target.value }))}
                  placeholder="https://www.dswd.gov.ph/..."
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="adm-prog-deadline" className="text-xs font-medium text-[#172033]">Deadline Note (optional)</label>
                <input
                  id="adm-prog-deadline"
                  type="text"
                  value={progForm.deadlineNote}
                  onChange={(e) => setProgForm((p) => ({ ...p, deadlineNote: e.target.value }))}
                  placeholder="e.g. Rolling intake or cycle date"
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="adm-prog-status" className="text-xs font-medium text-[#172033]">Publication Status</label>
                <select
                  id="adm-prog-status"
                  value={progForm.publicationStatus}
                  onChange={(e) =>
                    setProgForm((p) => ({
                      ...p,
                      publicationStatus: e.target.value as 'draft' | 'published' | 'archived',
                    }))
                  }
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="draft">Draft (hidden from public)</option>
                  <option value="published">Published (visible to citizens)</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="adm-prog-verified" className="text-xs font-medium text-[#172033]">Last Verified Date</label>
                <input
                  id="adm-prog-verified"
                  type="date"
                  required
                  value={progForm.lastVerifiedAt}
                  onChange={(e) => setProgForm((p) => ({ ...p, lastVerifiedAt: e.target.value }))}
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProgram}
                className="h-10 rounded-lg bg-[#173B70] px-5 text-xs font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
              >
                {savingProgram ? 'Saving...' : editingProgramId ? 'Update Program' : 'Save Program'}
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[#172033]">All Assistance Programs</h2>
              <span className="font-mono text-xs tabular-nums text-slate-500">{programs.length}</span>
            </div>

            {loadingPrograms ? (
              <p className="p-8 text-center text-sm text-slate-500">Loading programs...</p>
            ) : programs.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No assistance programs recorded yet. Add a verified official listing above.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {programs.map((p) => {
                  const safeUrl = getSafeHttpUrl(p.officialSourceUrl);
                  return (
                    <div key={p.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172033]">{p.title}</p>
                        <p className="text-xs text-slate-500">
                          {p.agencyAcronym} · <span className="capitalize">{p.publicationStatus}</span> · Verified {p.lastVerifiedAt}
                        </p>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                          >
                            Source
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditProgram(p)}
                          className="h-8 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-[#172033] hover:bg-slate-50"
                        >
                          Edit
                        </button>
                        {confirmDeleteProgramId === p.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteProgram(p.id)}
                              className="h-8 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProgramId(null)}
                              className="h-8 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteProgramId(p.id)}
                            className="h-8 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* EMERGENCY ALERTS */}
      {tab === 'alerts' && (
        <div className="space-y-6">
          <form onSubmit={handlePublishAlert} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-[#172033]">Publish Official Emergency Advisory</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="adm-alert-cat" className="text-xs font-medium text-[#172033]">Category</label>
                <select
                  id="adm-alert-cat"
                  value={alertForm.categoryId}
                  onChange={(e) => setAlertForm((a) => ({ ...a, categoryId: e.target.value }))}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  {incidentCategories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="adm-alert-sev" className="text-xs font-medium text-[#172033]">Severity</label>
                <select
                  id="adm-alert-sev"
                  value={alertForm.severity}
                  onChange={(e) =>
                    setAlertForm((a) => ({
                      ...a,
                      severity: e.target.value as 'advisory' | 'watch' | 'warning' | 'critical',
                    }))
                  }
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="advisory">Advisory</option>
                  <option value="watch">Watch</option>
                  <option value="warning">Warning</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label htmlFor="adm-alert-title" className="text-xs font-medium text-[#172033]">Title</label>
                <input
                  id="adm-alert-title"
                  type="text"
                  required
                  minLength={3}
                  value={alertForm.title}
                  onChange={(e) => setAlertForm((a) => ({ ...a, title: e.target.value }))}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="adm-alert-area" className="text-xs font-medium text-[#172033]">Affected Area</label>
                <input
                  id="adm-alert-area"
                  type="text"
                  required
                  value={alertForm.affectedArea}
                  onChange={(e) => setAlertForm((a) => ({ ...a, affectedArea: e.target.value }))}
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="adm-alert-source" className="text-xs font-medium text-[#172033]">Official Source Agency</label>
                <input
                  id="adm-alert-source"
                  type="text"
                  required
                  value={alertForm.officialSource}
                  onChange={(e) => setAlertForm((a) => ({ ...a, officialSource: e.target.value }))}
                  placeholder="e.g. PAGASA / NDRRMC"
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label htmlFor="adm-alert-url" className="text-xs font-medium text-[#172033]">Official Notice URL (optional)</label>
                <input
                  id="adm-alert-url"
                  type="url"
                  value={alertForm.sourceUrl}
                  onChange={(e) => setAlertForm((a) => ({ ...a, sourceUrl: e.target.value }))}
                  placeholder="https://..."
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label htmlFor="adm-alert-summary" className="text-xs font-medium text-[#172033]">Advisory Summary</label>
                <textarea
                  id="adm-alert-summary"
                  required
                  minLength={10}
                  rows={2}
                  value={alertForm.summary}
                  onChange={(e) => setAlertForm((a) => ({ ...a, summary: e.target.value }))}
                  className="rounded-lg border border-slate-300 p-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingAlert}
                className="h-10 rounded-lg bg-[#173B70] px-5 text-xs font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
              >
                {savingAlert ? 'Publishing...' : 'Publish Alert'}
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[#172033]">Published & Archived Alerts</h2>
              <span className="font-mono text-xs tabular-nums text-slate-500">{alerts.length}</span>
            </div>
            {loadingAlerts ? (
              <p className="p-8 text-center text-sm text-slate-500">Loading alerts...</p>
            ) : alerts.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No emergency advisories published yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {alerts.map((alert) => (
                  <div key={alert.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#172033]">{alert.title}</p>
                      <p className="text-xs text-slate-500">
                        <span className="capitalize">{alert.severity}</span> · {alert.affectedArea} · {alert.officialSource} ·{' '}
                        {alert.isActive ? 'Active' : 'Archived'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleAlertActive(alert)}
                      className="h-8 shrink-0 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {alert.isActive ? 'Archive' : 'Reactivate'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AUDIT LOGS */}
      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Filter by action, entity, or user..."
              aria-label="Filter audit logs"
              className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            {loadingLogs ? (
              <p className="p-8 text-center text-sm text-slate-500">Loading audit logs...</p>
            ) : logs.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No audit records found.</p>
            ) : (
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Entity</th>
                    <th className="px-4 py-3 font-semibold">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums text-slate-500">
                        {log.createdAt.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#173B70]">{log.action}</td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {log.entityType}
                        {log.entityId ? ` #${log.entityId}` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {log.actorName || log.actorEmail || 'System'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
