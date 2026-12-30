import React, { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import { readJsonSafely } from '../lib/http.ts';
import type { CommunityReportItem, PriceSubmissionItem } from '../types/kalinga.ts';

interface ModerationConsolePanelProps {
  onToast: (tone: 'success' | 'error', text: string) => void;
}

type ModTab = 'prices' | 'reports';
type PriceStatusFilter = 'pending' | 'under_review' | 'verified' | 'rejected' | 'all';
type ReportStatusFilter = 'pending' | 'under_review' | 'verified' | 'rejected' | 'archived' | 'all';

function formatPeso(value: number): string {
  return `₱${value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const ModerationConsolePanel: React.FC<ModerationConsolePanelProps> = ({ onToast }) => {
  const [tab, setTab] = useState<ModTab>('prices');
  const [counts, setCounts] = useState({ pendingPriceSubmissions: 0, pendingCommunityReports: 0 });
  const [priceStatus, setPriceStatus] = useState<PriceStatusFilter>('pending');
  const [reportStatus, setReportStatus] = useState<ReportStatusFilter>('pending');

  const [prices, setPrices] = useState<PriceSubmissionItem[]>([]);
  const [reports, setReports] = useState<CommunityReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [actingKey, setActingKey] = useState<string | null>(null);

  const loadCounts = useCallback(async () => {
    const res = await authFetch('/api/v1/moderation/queue');
    if (res.ok) {
      const body = await readJsonSafely<{
        pendingPriceSubmissions?: number;
        pendingCommunityReports?: number;
      }>(res);
      if (body) {
        setCounts({
          pendingPriceSubmissions: body.pendingPriceSubmissions ?? 0,
          pendingCommunityReports: body.pendingCommunityReports ?? 0,
        });
      }
    }
  }, []);

  const loadPrices = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = priceStatus === 'all' ? '' : `?status=${priceStatus}`;
      const res = await authFetch(`/api/v1/moderation/price-submissions${qs}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load price submissions queue.');
      setPrices(body.submissions ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  }, [priceStatus]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = reportStatus === 'all' ? '' : `?status=${reportStatus}`;
      const res = await authFetch(`/api/v1/moderation/reports${qs}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Unable to load community reports queue.');
      setReports(body.reports ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  }, [reportStatus]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    if (tab === 'prices') loadPrices();
    if (tab === 'reports') loadReports();
  }, [tab, loadPrices, loadReports]);

  const handlePriceReview = async (id: number, decision: 'under_review' | 'verified' | 'rejected') => {
    const key = `price-${id}`;
    setActingKey(key);
    try {
      const note = reviewNotes[key]?.trim() || null;
      const res = await authFetch(`/api/v1/moderation/price-submissions/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNotes: note }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not update submission.');
      setReviewNotes((prev) => ({ ...prev, [key]: '' }));
      await Promise.all([loadCounts(), loadPrices()]);
      onToast(
        'success',
        decision === 'verified'
          ? 'Price submission verified and added to immutable price history.'
          : `Price submission marked ${decision.replace('_', ' ')}.`,
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Review failed.');
    } finally {
      setActingKey(null);
    }
  };

  const handleReportReview = async (
    id: number,
    decision: 'under_review' | 'verified' | 'rejected' | 'archived',
  ) => {
    const key = `report-${id}`;
    setActingKey(key);
    try {
      const note = reviewNotes[key]?.trim() || null;
      const res = await authFetch(`/api/v1/moderation/reports/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, reviewNotes: note }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not update report.');
      setReviewNotes((prev) => ({ ...prev, [key]: '' }));
      await Promise.all([loadCounts(), loadReports()]);
      onToast('success', `Community report marked ${decision.replace('_', ' ')}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Review failed.');
    } finally {
      setActingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172033]">Moderation Queue</h1>
        <p className="mt-1 text-sm text-slate-600">
          Verify or reject community-submitted commodity prices and incident reports. Approving a price submission creates a permanent historical record without overwriting prior observations. Moderators do not have access to private household finances.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Pending price submissions</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
            {counts.pendingPriceSubmissions}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Pending community reports</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
            {counts.pendingCommunityReports}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-fit gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('prices')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'prices' ? 'bg-white text-[#173B70] shadow-xs' : 'text-slate-600 hover:text-[#172033]'
            }`}
          >
            Price Submissions
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              tab === 'reports' ? 'bg-white text-[#173B70] shadow-xs' : 'text-slate-600 hover:text-[#172033]'
            }`}
          >
            Community Reports
          </button>
        </div>

        {tab === 'prices' ? (
          <select
            value={priceStatus}
            onChange={(e) => setPriceStatus(e.target.value as PriceStatusFilter)}
            aria-label="Filter price submissions by status"
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium focus:border-[#2563EB] focus:outline-none"
          >
            <option value="pending">Pending review</option>
            <option value="under_review">Under review</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            <option value="all">All statuses</option>
          </select>
        ) : (
          <select
            value={reportStatus}
            onChange={(e) => setReportStatus(e.target.value as ReportStatusFilter)}
            aria-label="Filter community reports by status"
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium focus:border-[#2563EB] focus:outline-none"
          >
            <option value="pending">Pending review</option>
            <option value="under_review">Under review</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
            <option value="archived">Archived</option>
            <option value="all">All statuses</option>
          </select>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {tab === 'prices' && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-[#172033]">Community Price Observations</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">{prices.length}</span>
          </div>

          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">Loading submissions...</p>
          ) : prices.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-[#172033]">No price submissions in this view</p>
              <p className="mt-1 text-xs text-slate-500">
                Change the status filter above to inspect previously reviewed observations.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {prices.map((item) => {
                const key = `price-${item.id}`;
                const busy = actingKey === key;
                return (
                  <div key={item.id} className="space-y-3 px-5 py-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                      <p className="font-display text-sm font-semibold text-[#172033]">
                        {item.commodityName}{' '}
                        <span className="font-mono tabular-nums text-[#173B70]">
                          {formatPeso(item.price)} / {item.unit}
                        </span>
                      </p>
                      <span className="text-xs font-medium capitalize text-slate-500">
                        {item.status.replace('_', ' ')} · Observed {item.observedOn}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {item.establishmentName} · {item.cityMunicipality}
                      {item.notes ? ` · Note: ${item.notes}` : ''}
                    </p>
                    {item.reviewNotes && (
                      <p className="text-xs text-slate-500">Previous review note: {item.reviewNotes}</p>
                    )}

                    <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={reviewNotes[key] ?? ''}
                        onChange={(e) => setReviewNotes((prev) => ({ ...prev, [key]: e.target.value }))}
                        placeholder="Optional moderator note..."
                        aria-label={`Review note for price submission ${item.id}`}
                        className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handlePriceReview(item.id, 'under_review')}
                          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-50 disabled:opacity-60"
                        >
                          Under review
                        </button>
                        <button
                          type="button"
                          disabled={busy || item.status === 'verified'}
                          onClick={() => handlePriceReview(item.id, 'verified')}
                          className="h-9 rounded-lg bg-[#173B70] px-3 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#102A52] disabled:opacity-50"
                        >
                          Verify
                        </button>
                        <button
                          type="button"
                          disabled={busy || item.status === 'rejected'}
                          onClick={() => handlePriceReview(item.id, 'rejected')}
                          className="h-9 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 whitespace-nowrap hover:bg-red-100 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-[#172033]">Community Incident Reports</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">{reports.length}</span>
          </div>

          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">Loading reports...</p>
          ) : reports.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-[#172033]">No community reports in this view</p>
              <p className="mt-1 text-xs text-slate-500">
                Change the status filter above to inspect previously reviewed reports.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {reports.map((report) => {
                const key = `report-${report.id}`;
                const busy = actingKey === key;
                return (
                  <div key={report.id} className="space-y-3 px-5 py-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                      <p className="font-display text-sm font-semibold text-[#172033]">{report.title}</p>
                      <span className="text-xs font-medium capitalize text-slate-500">
                        {report.status.replace('_', ' ')} · {report.categoryName}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {report.approximateArea}, {report.cityMunicipality}
                      {report.latitude !== null && report.longitude !== null
                        ? ` · Approx. ${report.latitude.toFixed(3)}, ${report.longitude.toFixed(3)}`
                        : ''}
                    </p>
                    <p className="text-sm leading-relaxed text-slate-600">{report.description}</p>
                    {report.reviewNotes && (
                      <p className="text-xs text-slate-500">Previous review note: {report.reviewNotes}</p>
                    )}

                    <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        value={reviewNotes[key] ?? ''}
                        onChange={(e) => setReviewNotes((prev) => ({ ...prev, [key]: e.target.value }))}
                        placeholder="Optional moderator note..."
                        aria-label={`Review note for community report ${report.id}`}
                        className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs focus:border-[#2563EB] focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReportReview(report.id, 'under_review')}
                          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-50 disabled:opacity-60"
                        >
                          Under review
                        </button>
                        <button
                          type="button"
                          disabled={busy || report.status === 'verified'}
                          onClick={() => handleReportReview(report.id, 'verified')}
                          className="h-9 rounded-lg bg-[#173B70] px-3 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#102A52] disabled:opacity-50"
                        >
                          Verify
                        </button>
                        <button
                          type="button"
                          disabled={busy || report.status === 'rejected'}
                          onClick={() => handleReportReview(report.id, 'rejected')}
                          className="h-9 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 whitespace-nowrap hover:bg-red-100 disabled:opacity-50"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busy || report.status === 'archived'}
                          onClick={() => handleReportReview(report.id, 'archived')}
                          className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 whitespace-nowrap hover:bg-slate-100 disabled:opacity-50"
                        >
                          Archive
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
