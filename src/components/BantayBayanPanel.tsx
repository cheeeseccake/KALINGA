import React, { useCallback, useEffect, useState } from 'react';
import { Phone, ExternalLink } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { readJsonResponse, readJsonSafely } from '../lib/http.ts';
import { LeafletMap } from './LeafletMap.tsx';
import type {
  CommunityReportItem,
  EmergencyAlert,
  EmergencyContact,
  IncidentCategory,
} from '../types/kalinga.ts';

interface BantayBayanPanelProps {
  incidentCategories: IncidentCategory[];
  emergencyContacts: EmergencyContact[];
  onToast: (tone: 'success' | 'error', text: string) => void;
}

type TabId = 'map' | 'submit' | 'alerts' | 'hotlines';

export const BantayBayanPanel: React.FC<BantayBayanPanelProps> = ({
  incidentCategories,
  emergencyContacts,
  onToast,
}) => {
  const [tab, setTab] = useState<TabId>('map');
  const [reports, setReports] = useState<CommunityReportItem[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Submission form state
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(String(incidentCategories[0]?.id ?? ''));
  const [approximateArea, setApproximateArea] = useState('');
  const [cityMunicipality, setCityMunicipality] = useState('');
  const [description, setDescription] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (incidentCategories.length > 0 && !categoryId) {
      setCategoryId(String(incidentCategories[0].id));
    }
  }, [incidentCategories, categoryId]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const qs = categoryFilter ? `?category=${encodeURIComponent(categoryFilter)}` : '';
      const res = await authFetch(`/api/v1/community/reports${qs}`);
      if (res.ok) {
        const body = await readJsonSafely<{ reports?: CommunityReportItem[] }>(res);
        setReports(body?.reports ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  const loadAlerts = useCallback(async () => {
    const res = await fetch('/api/v1/community/alerts');
    if (res.ok) {
      const body = await readJsonSafely<{ alerts?: EmergencyAlert[] }>(res);
      setAlerts(body?.alerts ?? []);
    }
  }, []);

  useEffect(() => {
    if (tab === 'map') loadReports();
    if (tab === 'alerts') loadAlerts();
  }, [tab, loadReports, loadAlerts]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !categoryId || !approximateArea.trim() || !cityMunicipality.trim() || description.trim().length < 10) {
      onToast('error', 'Please complete all required fields (description at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/community/reports', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: Number(categoryId),
          title: title.trim(),
          approximateArea: approximateArea.trim(),
          cityMunicipality: cityMunicipality.trim(),
          description: description.trim(),
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
        }),
      });
      await readJsonResponse(res, 'Could not submit community report.');
      setTitle('');
      setApproximateArea('');
      setCityMunicipality('');
      setDescription('');
      setCoords(null);
      await loadReports();
      setTab('map');
      onToast('success', 'Community report submitted for moderator review.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172033]">Bantay Bayan</h1>
        <p className="mt-1 text-sm text-slate-600">
          Community incident monitoring using approximate neighborhood areas only. KALINGA is not an official emergency response authority—call <span className="font-mono font-semibold text-[#173B70]">911</span> for emergencies.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {[
          { id: 'map', label: 'Incident Map & Reports' },
          { id: 'submit', label: 'Submit Report' },
          { id: 'alerts', label: 'Emergency Alerts' },
          { id: 'hotlines', label: 'Emergency Hotlines' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as TabId)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === item.id ? 'bg-white text-[#173B70] shadow-xs' : 'text-slate-600 hover:text-[#172033]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* MAP & REPORTS */}
      {tab === 'map' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter reports by category"
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All incident categories</option>
              {incidentCategories.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>

            <p className="text-xs text-slate-500">
              Verified reports appear publicly with rounded (~110m) coordinates. Your pending reports are visible only to you and moderators.
            </p>
          </div>

          <LeafletMap reports={reports} heightClass="h-96" />

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[#172033]">Community Reports</h2>
            </div>
            {loading ? (
              <p className="p-8 text-center text-sm text-slate-500">Loading community reports...</p>
            ) : reports.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-[#172033]">No community reports yet</p>
                <p className="mt-1 text-xs text-slate-500">Submit an incident affecting your neighborhood or barangay.</p>
                <button
                  type="button"
                  onClick={() => setTab('submit')}
                  className="mt-3 h-9 rounded-lg bg-[#173B70] px-4 text-xs font-semibold text-white hover:bg-[#102A52]"
                >
                  Submit first report
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.map((r) => (
                  <div key={r.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-[#172033]">{r.title}</p>
                      <span className="text-xs font-medium capitalize text-slate-500">
                        {r.status.replace('_', ' ')}{r.isOwn ? ' · Your report' : ''}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {r.categoryName} · {r.approximateArea}, {r.cityMunicipality}
                      {r.latitude !== null && r.longitude !== null
                        ? ` · Approx. ${r.latitude.toFixed(3)}, ${r.longitude.toFixed(3)}`
                        : ''}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{r.description}</p>
                    {r.reviewNotes && (
                      <p className="mt-1 text-xs text-slate-500">Moderator note: {r.reviewNotes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBMIT REPORT */}
      {tab === 'submit' && (
        <form onSubmit={handleSubmit} className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 md:p-8">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#172033]">Submit Community Incident Report</h2>
            <p className="mt-1 text-sm text-slate-600">
              Do not enter exact house numbers or private home addresses. Use major intersections, landmarks, or barangay names.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="bb-title" className="text-sm font-medium text-[#172033]">Headline</label>
              <input
                id="bb-title"
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Knee-deep flooding along avenue"
                className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="bb-cat" className="text-sm font-medium text-[#172033]">Incident Category</label>
              <select
                id="bb-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                {incidentCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="bb-area" className="text-sm font-medium text-[#172033]">Approximate Area / Landmark</label>
              <input
                id="bb-area"
                type="text"
                required
                value={approximateArea}
                onChange={(e) => setApproximateArea(e.target.value)}
                placeholder="e.g. Near Brgy. Hall / Intersection"
                className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="bb-city" className="text-sm font-medium text-[#172033]">City / Municipality</label>
              <input
                id="bb-city"
                type="text"
                required
                value={cityMunicipality}
                onChange={(e) => setCityMunicipality(e.target.value)}
                placeholder="e.g. Quezon City"
                className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="bb-desc" className="text-sm font-medium text-[#172033]">Description</label>
              <textarea
                id="bb-desc"
                rows={3}
                required
                minLength={10}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide concise factual details (passability, duration, affected services)..."
                className="rounded-lg border border-slate-300 p-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[#172033]">
                Optional: Click the map to mark an approximate area
              </p>
              {coords && (
                <div className="flex items-center gap-3 text-xs text-slate-600">
                  <span className="font-mono tabular-nums">
                    Approx: {coords.lat.toFixed(3)}, {coords.lng.toFixed(3)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCoords(null)}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    Clear pin
                  </button>
                </div>
              )}
            </div>
            <LeafletMap
              selectable
              selectedCoords={coords}
              onSelectCoords={setCoords}
              heightClass="h-72"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="h-11 rounded-lg bg-[#173B70] px-5 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Report for Review'}
            </button>
          </div>
        </form>
      )}

      {/* EMERGENCY ALERTS */}
      {tab === 'alerts' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-[#172033]">Official Emergency Announcements</h2>
          <p className="mt-1 text-sm text-slate-600">
            Zero placeholder alerts are seeded. Only verified, source-attributed advisories are published here.
          </p>
          {alerts.length === 0 ? (
            <div className="mt-5 rounded-lg border border-dashed border-slate-200 bg-[#F7F9FC] p-8 text-center text-sm text-slate-600">
              No active emergency announcements are currently published.
            </div>
          ) : (
            <ul className="mt-5 divide-y divide-slate-100">
              {alerts.map((a) => (
                <li key={a.id} className="py-4">
                  <p className="font-semibold text-[#172033]">
                    {a.title}
                    <span className="ml-2 text-xs font-normal capitalize text-slate-500">· {a.severity}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {a.affectedArea} · Source: {a.officialSource}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{a.summary}</p>
                  {a.sourceUrl && (
                    <a
                      href={a.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Official notice
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* EMERGENCY HOTLINES */}
      {tab === 'hotlines' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-[#172033]">National Emergency Contacts</h2>
          <div className="mt-4 divide-y divide-slate-100">
            {emergencyContacts.map((contact) => (
              <div key={contact.id} className="flex flex-col gap-1.5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-[#172033]">{contact.name}</p>
                  <p className="text-xs text-slate-500">
                    {contact.agency} · {contact.scope} · Verified {contact.lastVerifiedAt}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-[#173B70]">
                    <Phone className="h-3.5 w-3.5" />
                    {contact.contactNumber}
                  </span>
                  {contact.officialUrl && (
                    <a
                      href={contact.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Source
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
