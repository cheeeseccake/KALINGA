import React, { useCallback, useEffect, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { readJsonResponse, readJsonSafely } from '../lib/http.ts';
import { CommuteCalculator } from './CommuteCalculator.tsx';
import type {
  CommuteExpenseItem,
  SavedRouteItem,
  TransportDisruptionItem,
  TransportMode,
} from '../types/kalinga.ts';

interface CommuteSurvivalPanelProps {
  modes: TransportMode[];
  defaultDays: number;
  onToast: (tone: 'success' | 'error', text: string) => void;
}

type TabId = 'calculator' | 'routes' | 'history' | 'disruptions' | 'directory';

const php = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
});

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const CommuteSurvivalPanel: React.FC<CommuteSurvivalPanelProps> = ({
  modes,
  defaultDays,
  onToast,
}) => {
  const [tab, setTab] = useState<TabId>('calculator');
  const [routes, setRoutes] = useState<SavedRouteItem[]>([]);
  const [expenses, setExpenses] = useState<CommuteExpenseItem[]>([]);
  const [monthlyTotal, setMonthlyTotal] = useState(0);
  const [currentMonth, setCurrentMonth] = useState('');
  const [disruptions, setDisruptions] = useState<TransportDisruptionItem[]>([]);

  // Save route form
  const [routeName, setRouteName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [routeModeId, setRouteModeId] = useState(String(modes[0]?.id ?? ''));
  const [routeFare, setRouteFare] = useState('15');
  const [routeDailyTrips, setRouteDailyTrips] = useState('2');
  const [routeDays, setRouteDays] = useState(String(defaultDays));
  const [savingRoute, setSavingRoute] = useState(false);

  // Expense form
  const [expRouteId, setExpRouteId] = useState('');
  const [expModeId, setExpModeId] = useState(String(modes[0]?.id ?? ''));
  const [expDate, setExpDate] = useState(getTodayIso());
  const [expTrips, setExpTrips] = useState('2');
  const [expFare, setExpFare] = useState('15');
  const [expNotes, setExpNotes] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  // Disruption form
  const [disTitle, setDisTitle] = useState('');
  const [disArea, setDisArea] = useState('');
  const [disModeId, setDisModeId] = useState('');
  const [disDesc, setDisDesc] = useState('');
  const [savingDis, setSavingDis] = useState(false);

  useEffect(() => {
    if (modes.length > 0 && !routeModeId) {
      setRouteModeId(String(modes[0].id));
      setExpModeId(String(modes[0].id));
    }
  }, [modes, routeModeId]);

  const loadRoutes = useCallback(async () => {
    const res = await authFetch('/api/v1/commute/routes');
    if (res.ok) {
      const body = await readJsonSafely<{ routes?: SavedRouteItem[] }>(res);
      setRoutes(body?.routes ?? []);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    const res = await authFetch('/api/v1/commute/history');
    if (res.ok) {
      const body = await readJsonSafely<{
        expenses?: CommuteExpenseItem[];
        monthlyTotal?: number;
        currentMonth?: string;
      }>(res);
      setExpenses(body?.expenses ?? []);
      setMonthlyTotal(body?.monthlyTotal ?? 0);
      setCurrentMonth(body?.currentMonth ?? '');
    }
  }, []);

  const loadDisruptions = useCallback(async () => {
    const res = await authFetch('/api/v1/commute/disruptions');
    if (res.ok) {
      const body = await readJsonSafely<{ disruptions?: TransportDisruptionItem[] }>(res);
      setDisruptions(body?.disruptions ?? []);
    }
  }, []);

  useEffect(() => {
    if (tab === 'routes') loadRoutes();
    if (tab === 'history') {
      loadRoutes();
      loadHistory();
    }
    if (tab === 'disruptions') loadDisruptions();
  }, [tab, loadRoutes, loadHistory, loadDisruptions]);

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRoute(true);
    try {
      const res = await authFetch('/api/v1/commute/routes', {
        method: 'POST',
        body: JSON.stringify({
          modeId: Number(routeModeId),
          name: routeName.trim(),
          originLabel: origin.trim(),
          destinationLabel: destination.trim(),
          farePerTrip: Number(routeFare),
          dailyTrips: Number(routeDailyTrips),
          commuteDaysPerMonth: Number(routeDays),
        }),
      });
      await readJsonResponse(res, 'Could not save route.');
      setRouteName('');
      setOrigin('');
      setDestination('');
      await loadRoutes();
      onToast('success', 'Commute route saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingRoute(false);
    }
  };

  const handleToggleFavorite = async (id: number, current: boolean) => {
    const res = await authFetch(`/api/v1/commute/routes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isFavorite: !current }),
    });
    if (res.ok) {
      await loadRoutes();
    }
  };

  const handleDeleteRoute = async (id: number) => {
    const res = await authFetch(`/api/v1/commute/routes/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadRoutes();
      onToast('success', 'Saved route removed.');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExp(true);
    try {
      const res = await authFetch('/api/v1/commute/history', {
        method: 'POST',
        body: JSON.stringify({
          routeId: expRouteId ? Number(expRouteId) : null,
          modeId: Number(expModeId),
          tripDate: expDate,
          tripsCount: Number(expTrips),
          farePerTrip: Number(expFare),
          notes: expNotes.trim() || null,
        }),
      });
      await readJsonResponse(res, 'Could not log trip expense.');
      setExpNotes('');
      await loadHistory();
      onToast('success', 'Commute expense logged.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    const res = await authFetch(`/api/v1/commute/history/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadHistory();
      onToast('success', 'Expense entry removed.');
    }
  };

  const handleSubmitDisruption = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDis(true);
    try {
      const res = await authFetch('/api/v1/commute/disruptions', {
        method: 'POST',
        body: JSON.stringify({
          modeId: disModeId ? Number(disModeId) : null,
          title: disTitle.trim(),
          areaLabel: disArea.trim(),
          description: disDesc.trim(),
        }),
      });
      await readJsonResponse(res, 'Could not submit report.');
      setDisTitle('');
      setDisArea('');
      setDisDesc('');
      await loadDisruptions();
      onToast('success', 'Disruption report submitted for review.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSavingDis(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172033]">Commute Survival</h1>
        <p className="mt-1 text-sm text-slate-600">
          Estimated routes and fares are planning guides only. Verify actual fares with LTFRB, rail, or operator advisories.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {[
          { id: 'calculator', label: 'Calculator' },
          { id: 'routes', label: 'Saved Routes & Compare' },
          { id: 'history', label: 'Expense History' },
          { id: 'disruptions', label: 'Disruption Reports' },
          { id: 'directory', label: 'Transport Directory' },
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

      {tab === 'calculator' && <CommuteCalculator modes={modes} defaultDays={defaultDays} />}

      {tab === 'routes' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveRoute} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              placeholder="Route name (e.g. Home to BGC)"
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Origin area"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Destination area"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
            <select
              value={routeModeId}
              onChange={(e) => setRouteModeId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              {modes.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              step="0.5"
              required
              placeholder="Fare per trip"
              value={routeFare}
              onChange={(e) => setRouteFare(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="number"
              min="1"
              max="12"
              required
              placeholder="Trips / day"
              value={routeDailyTrips}
              onChange={(e) => setRouteDailyTrips(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="number"
              min="1"
              max="31"
              required
              placeholder="Days / month"
              value={routeDays}
              onChange={(e) => setRouteDays(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingRoute}
              className="h-10 rounded-lg bg-[#173B70] px-4 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
            >
              {savingRoute ? 'Saving...' : 'Save Route'}
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {routes.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No saved commute routes yet. Save two routes to compare their monthly cost.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Route</th>
                      <th className="px-5 py-3">Mode</th>
                      <th className="px-5 py-3 text-right">Daily</th>
                      <th className="px-5 py-3 text-right">Monthly est.</th>
                      <th className="px-5 py-3 text-right">Annual est.</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {routes.map((r) => (
                      <tr key={r.id}>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#172033]">{r.name}</p>
                          <p className="text-xs text-slate-500">{r.originLabel} → {r.destinationLabel}</p>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{r.modeName}</td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums">{php.format(r.dailyCost)}</td>
                        <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-[#173B70]">
                          {php.format(r.monthlyEstimate)}
                          <span className="block text-[11px] font-normal text-slate-400">{r.commuteDaysPerMonth} days</span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-600">
                          {php.format(r.monthlyEstimate * 12)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleFavorite(r.id, r.isFavorite)}
                              aria-label="Toggle favorite route"
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${
                                r.isFavorite
                                  ? 'border-amber-200 bg-amber-50 text-amber-600'
                                  : 'border-slate-200 text-slate-400 hover:text-amber-600'
                              }`}
                            >
                              <Star className="h-3.5 w-3.5" fill={r.isFavorite ? 'currentColor' : 'none'} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRoute(r.id)}
                              aria-label="Delete saved route"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Logged commute spending ({currentMonth || 'this month'})</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
              {php.format(monthlyTotal)}
            </p>
          </div>

          <form onSubmit={handleAddExpense} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-2 lg:grid-cols-6">
            <select
              value={expRouteId}
              onChange={(e) => {
                const val = e.target.value;
                setExpRouteId(val);
                const found = routes.find((r) => String(r.id) === val);
                if (found) {
                  setExpModeId(String(found.modeId));
                  setExpFare(String(found.farePerTrip));
                  setExpTrips(String(found.dailyTrips));
                }
              }}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">Optional saved route</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            <select
              value={expModeId}
              onChange={(e) => setExpModeId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            >
              {modes.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <input
              type="date"
              required
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="number"
              min="1"
              max="20"
              required
              placeholder="Trips"
              value={expTrips}
              onChange={(e) => setExpTrips(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="number"
              min="0.5"
              step="0.5"
              required
              placeholder="Fare / trip"
              value={expFare}
              onChange={(e) => setExpFare(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingExp}
              className="h-10 rounded-lg bg-[#173B70] px-4 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
            >
              {savingExp ? 'Logging...' : 'Log Trip'}
            </button>
            <input
              type="text"
              placeholder="Optional note (e.g. Heavy rain surcharge)"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm sm:col-span-2 lg:col-span-6 focus:border-[#2563EB] focus:outline-none"
            />
          </form>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {expenses.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No commute expenses logged yet.</p>
            ) : (
              expenses.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm">
                  <div>
                    <p className="font-semibold text-[#172033]">
                      {e.modeName} · {e.tripsCount} {e.tripsCount === 1 ? 'trip' : 'trips'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {e.tripDate}{e.notes ? ` · ${e.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold tabular-nums text-[#173B70]">{php.format(e.totalCost)}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteExpense(e.id)}
                      aria-label="Delete commute expense"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'disruptions' && (
        <div className="space-y-6">
          <form onSubmit={handleSubmitDisruption} className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Disruption headline (e.g. Rerouting near overpass)"
              value={disTitle}
              onChange={(e) => setDisTitle(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Approximate area (never exact home address)"
              value={disArea}
              onChange={(e) => setDisArea(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
            <select
              value={disModeId}
              onChange={(e) => setDisModeId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:col-span-2 focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">All / unspecified transport mode</option>
              {modes.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <textarea
              required
              rows={2}
              placeholder="Describe the disruption briefly..."
              value={disDesc}
              onChange={(e) => setDisDesc(e.target.value)}
              className="rounded-lg border border-slate-300 p-3 text-sm sm:col-span-2 focus:border-[#2563EB] focus:outline-none"
            />
            <div className="flex justify-end sm:col-span-2">
              <button
                type="submit"
                disabled={savingDis}
                className="h-10 rounded-lg bg-[#173B70] px-5 text-sm font-semibold text-white hover:bg-[#102A52] disabled:opacity-60"
              >
                {savingDis ? 'Submitting...' : 'Submit Disruption Report'}
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {disruptions.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">No transport disruption reports yet.</p>
            ) : (
              disruptions.map((d) => (
                <div key={d.id} className="px-5 py-4">
                  <p className="font-semibold text-[#172033]">
                    {d.title}
                    <span className="ml-2 text-xs font-normal capitalize text-slate-500">· {d.status}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {d.areaLabel}{d.modeName ? ` · ${d.modeName}` : ''}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{d.description}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'directory' && (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {modes.map((m) => (
            <div key={m.id} className="grid gap-2 px-5 py-4 md:grid-cols-12 md:items-center">
              <p className="font-semibold text-[#172033] md:col-span-4">{m.name}</p>
              <p className="text-sm text-slate-600 md:col-span-5">{m.description}</p>
              <p className="text-xs text-slate-500 md:col-span-3 md:text-right">{m.fareNote}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
