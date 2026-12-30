import React, { useCallback, useEffect, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { Search } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { readJsonResponse, readJsonSafely } from '../lib/http.ts';
import type {
  CommodityCatalogItem,
  CommodityCategory,
  PriceHistoryPoint,
  PriceSubmissionItem,
  VerifiedPriceItem,
} from '../types/kalinga.ts';

interface PresyoTrackerPanelProps {
  categories: CommodityCategory[];
  onToast: (tone: 'success' | 'error', text: string) => void;
}

type TabId = 'directory' | 'history' | 'submit' | 'submissions';

const php = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
});

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const PresyoTrackerPanel: React.FC<PresyoTrackerPanelProps> = ({
  categories,
  onToast,
}) => {
  const [tab, setTab] = useState<TabId>('directory');
  const [commodities, setCommodities] = useState<CommodityCatalogItem[]>([]);
  const [verifiedPrices, setVerifiedPrices] = useState<VerifiedPriceItem[]>([]);
  const [mySubmissions, setMySubmissions] = useState<PriceSubmissionItem[]>([]);
  const [history, setHistory] = useState<PriceHistoryPoint[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [selectedCommodityId, setSelectedCommodityId] = useState<number | null>(null);

  // Submission form
  const [subCommodityId, setSubCommodityId] = useState('');
  const [subEstablishment, setSubEstablishment] = useState('');
  const [subCity, setSubCity] = useState('');
  const [subPrice, setSubPrice] = useState('');
  const [subUnit, setSubUnit] = useState('kg');
  const [subDate, setSubDate] = useState(getTodayIso());
  const [subNotes, setSubNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (categoryFilter) qs.set('category', categoryFilter);
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());
      const [catRes, priceRes] = await Promise.all([
        fetch(`/api/v1/commodities?${qs.toString()}`),
        fetch(`/api/v1/prices?${new URLSearchParams({ ...(cityFilter.trim() ? { city: cityFilter.trim() } : {}) }).toString()}`),
      ]);
      if (catRes.ok) {
        const body = await readJsonSafely<{ commodities?: CommodityCatalogItem[] }>(catRes);
        const items: CommodityCatalogItem[] = body?.commodities ?? [];
        setCommodities(items);
        if (items.length > 0 && !selectedCommodityId) {
          setSelectedCommodityId(items[0].id);
        }
        if (items.length > 0 && !subCommodityId) {
          setSubCommodityId(String(items[0].id));
          setSubUnit(items[0].standardUnit);
        }
      }
      if (priceRes.ok) {
        const pBody = await readJsonSafely<{ prices?: VerifiedPriceItem[] }>(priceRes);
        setVerifiedPrices(pBody?.prices ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, searchQuery, cityFilter, selectedCommodityId, subCommodityId]);

  const loadSubmissions = useCallback(async () => {
    const res = await authFetch('/api/v1/price-submissions');
    if (res.ok) {
      const body = await readJsonSafely<{ submissions?: PriceSubmissionItem[] }>(res);
      setMySubmissions(body?.submissions ?? []);
    }
  }, []);

  const loadHistory = useCallback(async (commodityId: number) => {
    const res = await fetch(`/api/v1/prices/${commodityId}/history`);
    if (res.ok) {
      const body = await readJsonSafely<{ history?: PriceHistoryPoint[] }>(res);
      setHistory(body?.history ?? []);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (tab === 'submissions') {
      loadSubmissions();
    }
    if (tab === 'history' && selectedCommodityId) {
      loadHistory(selectedCommodityId);
    }
  }, [tab, selectedCommodityId, loadSubmissions, loadHistory]);

  const handleSubmitPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(subPrice);
    const commodityId = Number(subCommodityId);
    if (!commodityId || !Number.isFinite(price) || price <= 0 || !subEstablishment.trim() || !subCity.trim()) {
      onToast('error', 'Complete commodity, establishment, city, and valid price.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/v1/price-submissions', {
        method: 'POST',
        body: JSON.stringify({
          commodityId,
          establishmentName: subEstablishment.trim(),
          cityMunicipality: subCity.trim(),
          price,
          unit: subUnit.trim(),
          observedOn: subDate,
          notes: subNotes.trim() || null,
        }),
      });
      await readJsonResponse(res, 'Submission failed.');
      setSubEstablishment('');
      setSubPrice('');
      setSubNotes('');
      await loadSubmissions();
      setTab('submissions');
      onToast('success', 'Price observation submitted for moderator verification.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to submit price.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172033]">Presyo Tracker</h1>
        <p className="mt-1 text-sm text-slate-600">
          Historical price records are immutable. Zero unverified or sample numbers are displayed as current prices.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {[
          { id: 'directory', label: 'Catalog & Comparison' },
          { id: 'history', label: 'Price History Chart' },
          { id: 'submit', label: 'Submit Observation' },
          { id: 'submissions', label: 'My Submissions' },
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

      {/* DIRECTORY & COMPARISON */}
      {tab === 'directory' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search commodities..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>

            <input
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Filter verified by city..."
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading commodity directory...</div>
            ) : commodities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No commodities match your filters.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Commodity</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3">Unit</th>
                      <th className="px-5 py-3 text-right">Latest verified</th>
                      <th className="px-5 py-3 text-right">Records</th>
                      <th className="px-5 py-3 text-right">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {commodities.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#172033]">{c.name}</p>
                          {c.description && <p className="text-xs text-slate-500">{c.description}</p>}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{c.categoryName}</td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-500">{c.standardUnit}</td>
                        <td className="px-5 py-3.5 text-right font-mono text-sm tabular-nums text-[#173B70]">
                          {c.latestVerifiedPrice !== null ? (
                            <>
                              {php.format(c.latestVerifiedPrice)}
                              <span className="block text-[11px] font-normal text-slate-400">
                                {c.latestObservedOn}
                              </span>
                            </>
                          ) : (
                            <span className="text-xs font-sans text-slate-400">No verified price yet</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-500">
                          {c.verifiedCount}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCommodityId(c.id);
                              setTab('history');
                            }}
                            className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                          >
                            View history
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-[#172033]">
              Recent Verified Observations {cityFilter.trim() ? `in ${cityFilter.trim()}` : ''}
            </h2>
            {verifiedPrices.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                No verified price observations yet. Submit an observation and a moderator can verify it into the historical ledger.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {verifiedPrices.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#172033]">
                        {p.commodityName} · {p.establishmentName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {p.cityMunicipality} · Observed {p.observedOn} · Source: {p.sourceType} (Verified)
                      </p>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-[#173B70]">
                      {php.format(p.price)} / {p.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* HISTORY CHART */}
      {tab === 'history' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#172033]">Historical Price Trend</h2>
              <p className="text-xs text-slate-500">Displays verified immutable observations chronologically.</p>
            </div>
            <select
              value={selectedCommodityId ?? ''}
              onChange={(e) => setSelectedCommodityId(Number(e.target.value))}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              {commodities.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.standardUnit})</option>
              ))}
            </select>
          </div>

          {history.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-200 bg-[#F7F9FC] p-10 text-center">
              <p className="text-sm font-medium text-[#172033]">No verified historical records for this commodity yet</p>
              <button
                type="button"
                onClick={() => setTab('submit')}
                className="mt-3 h-9 rounded-lg bg-[#173B70] px-4 text-xs font-semibold text-white hover:bg-[#102A52]"
              >
                Submit first price observation
              </button>
            </div>
          ) : (
            <div className="mt-6 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={history} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="observedOn" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    formatter={(val) => php.format(Number(val ?? 0))}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  />
                  <Line type="monotone" dataKey="price" stroke="#173B70" strokeWidth={2} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* SUBMIT PRICE */}
      {tab === 'submit' && (
        <form onSubmit={handleSubmitPrice} className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 md:p-8">
          <h2 className="font-display text-lg font-semibold text-[#172033]">Submit Community Price Observation</h2>
          <p className="mt-1 text-sm text-slate-600">
            New submissions enter the queue as <span className="font-semibold">pending</span> and only become public history after moderator verification.
          </p>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="sub-commodity" className="text-sm font-medium text-[#172033]">Commodity</label>
              <select
                id="sub-commodity"
                value={subCommodityId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSubCommodityId(id);
                  const found = commodities.find((c) => String(c.id) === id);
                  if (found) setSubUnit(found.standardUnit);
                }}
                className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              >
                {commodities.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.standardUnit})</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sub-est" className="text-sm font-medium text-[#172033]">Market or Store Name</label>
              <input
                id="sub-est"
                type="text"
                required
                value={subEstablishment}
                onChange={(e) => setSubEstablishment(e.target.value)}
                placeholder="e.g. Nepa Q-Mart"
                className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sub-city" className="text-sm font-medium text-[#172033]">City / Municipality</label>
              <input
                id="sub-city"
                type="text"
                required
                value={subCity}
                onChange={(e) => setSubCity(e.target.value)}
                placeholder="e.g. Quezon City"
                className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sub-price" className="text-sm font-medium text-[#172033]">Observed Price (PHP)</label>
              <input
                id="sub-price"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={subPrice}
                onChange={(e) => setSubPrice(e.target.value)}
                placeholder="e.g. 52.00"
                className="h-11 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sub-unit" className="text-sm font-medium text-[#172033]">Unit</label>
              <input
                id="sub-unit"
                type="text"
                required
                value={subUnit}
                onChange={(e) => setSubUnit(e.target.value)}
                className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="sub-date" className="text-sm font-medium text-[#172033]">Observation Date</label>
              <input
                id="sub-date"
                type="date"
                required
                value={subDate}
                onChange={(e) => setSubDate(e.target.value)}
                className="h-11 rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="sub-notes" className="text-sm font-medium text-[#172033]">Notes (optional)</label>
              <input
                id="sub-notes"
                type="text"
                value={subNotes}
                onChange={(e) => setSubNotes(e.target.value)}
                placeholder="Stall section or variety note"
                className="h-11 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="h-11 rounded-lg bg-[#173B70] px-5 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit for Review'}
            </button>
          </div>
        </form>
      )}

      {/* MY SUBMISSIONS */}
      {tab === 'submissions' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {mySubmissions.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">You have not submitted any price observations yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {mySubmissions.map((s) => (
                <div key={s.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#172033]">
                      {s.commodityName} · {s.establishmentName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {s.cityMunicipality} · Observed {s.observedOn} · Status: <span className="capitalize font-semibold">{s.status.replace('_', ' ')}</span>
                    </p>
                    {s.reviewNotes && (
                      <p className="mt-1 text-xs text-slate-600">Review note: {s.reviewNotes}</p>
                    )}
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#173B70]">
                    {php.format(s.price)} / {s.unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
