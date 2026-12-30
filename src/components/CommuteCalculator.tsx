import React, { useState } from 'react';
import { Calculator } from 'lucide-react';
import { readJsonResponse } from '../lib/http.ts';
import type { CommuteCalcResult, TransportMode } from '../types/kalinga.ts';

interface CommuteCalculatorProps {
  modes: TransportMode[];
  defaultDays?: number;
  compact?: boolean;
}

const pesoFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2,
});

export const CommuteCalculator: React.FC<CommuteCalculatorProps> = ({
  modes,
  defaultDays = 22,
  compact = false,
}) => {
  const [modeSlug, setModeSlug] = useState<string>(modes[0]?.slug || 'jeepney');
  const [farePerTrip, setFarePerTrip] = useState<string>('15');
  const [tripType, setTripType] = useState<'round' | 'one_way'>('round');
  const [commuteDays, setCommuteDays] = useState<string>(String(defaultDays));
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CommuteCalcResult | null>(null);

  const dailyTrips = tripType === 'round' ? 2 : 1;

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedFare = Number(farePerTrip);
    const parsedDays = Number(commuteDays);

    if (!Number.isFinite(parsedFare) || parsedFare <= 0) {
      setError('Enter a fare per trip greater than 0.');
      return;
    }
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 31) {
      setError('Enter between 1 and 31 commuting days per month.');
      return;
    }

    setCalculating(true);
    try {
      const response = await fetch('/api/v1/commute/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farePerTrip: parsedFare,
          dailyTrips,
          commuteDays: parsedDays,
        }),
      });
      const data = await readJsonResponse<CommuteCalcResult>(
        response,
        'Could not calculate commute estimate.',
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calculation failed.');
    } finally {
      setCalculating(false);
    }
  };

  const selectedMode = modes.find((m) => m.slug === modeSlug);

  return (
    <div className={compact ? '' : 'rounded-xl border border-slate-200 bg-white p-6 md:p-8'}>
      <div className="mb-6 flex flex-col gap-1">
        <h3 className="text-lg font-semibold text-[#172033]">Commute Expense Calculator</h3>
        <p className="text-sm text-slate-600">
          Daily expense equals fare per trip multiplied by daily trips. Monthly estimate multiplies that total by your commuting days.
        </p>
      </div>

      <form onSubmit={handleCalculate} className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="commute-mode" className="text-sm font-medium text-[#172033]">
            Transport mode
          </label>
          <select
            id="commute-mode"
            value={modeSlug}
            onChange={(e) => setModeSlug(e.target.value)}
            className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#172033] transition-colors focus:border-[#2563EB] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/20"
          >
            {modes.length > 0 ? (
              modes.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.name}
                </option>
              ))
            ) : (
              <option value="jeepney">Traditional / Modern Jeepney</option>
            )}
          </select>
          {selectedMode && (
            <p className="text-xs text-slate-500">{selectedMode.fareNote}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="fare-per-trip" className="text-sm font-medium text-[#172033]">
            Total fare per trip (PHP)
          </label>
          <input
            id="fare-per-trip"
            type="number"
            min="0.5"
            max="10000"
            step="0.5"
            value={farePerTrip}
            onChange={(e) => setFarePerTrip(e.target.value)}
            className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-[#172033] transition-colors focus:border-[#2563EB] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/20"
            placeholder="e.g. 15"
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-[#172033]">Daily trips</span>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTripType('one_way')}
              className={`h-9 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                tripType === 'one_way'
                  ? 'bg-white text-[#173B70] shadow-xs'
                  : 'text-slate-600 hover:text-[#172033]'
              }`}
            >
              One-way (1)
            </button>
            <button
              type="button"
              onClick={() => setTripType('round')}
              className={`h-9 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                tripType === 'round'
                  ? 'bg-white text-[#173B70] shadow-xs'
                  : 'text-slate-600 hover:text-[#172033]'
              }`}
            >
              Round-trip (2)
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="commute-days" className="text-sm font-medium text-[#172033]">
            Commuting days per month
          </label>
          <input
            id="commute-days"
            type="number"
            min="1"
            max="31"
            step="1"
            value={commuteDays}
            onChange={(e) => setCommuteDays(e.target.value)}
            className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-mono tabular-nums text-[#172033] transition-colors focus:border-[#2563EB] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/20"
            required
          />
        </div>

        {error && (
          <div className="md:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-1">
          <p className="text-xs text-slate-500">
            Calculations are computed via the KALINGA API. Verify fares with official operator notices.
          </p>
          <button
            type="submit"
            disabled={calculating}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#173B70] px-5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#102A52] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <Calculator className="h-4 w-4" />
            {calculating ? 'Calculating...' : 'Calculate Estimate'}
          </button>
        </div>
      </form>

      {result && (
        <div className="mt-6 grid gap-4 border-t border-slate-200 pt-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-slate-500">Daily commute expense</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
              {pesoFormatter.format(result.dailyExpense)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {pesoFormatter.format(result.farePerTrip)} × {result.dailyTrips} {result.dailyTrips === 1 ? 'trip' : 'trips'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Monthly estimate ({result.commuteDays} days)</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#172033]">
              {pesoFormatter.format(result.monthlyEstimate)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{result.disclaimer}</p>
          </div>
        </div>
      )}
    </div>
  );
};
