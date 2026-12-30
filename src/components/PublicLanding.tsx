import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Search,
  Phone,
  ShieldCheck,
  Wallet,
  Compass,
  ShoppingBasket,
  AlertTriangle,
  Landmark,
} from 'lucide-react';
import { useAuth } from '../providers/AuthProvider.tsx';
import { CommuteCalculator } from './CommuteCalculator.tsx';
import type { PublicOverviewData } from '../types/kalinga.ts';

interface PublicLandingProps {
  overview: PublicOverviewData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenWorkspace: (section?: string) => void;
}

const HERO_IMG = '/src/assets/images/hero_manila_civic_1798484628119.jpg';
const MARKET_IMG = '/src/assets/images/module_market_fresh_1798484629964.jpg';
const TRANSIT_IMG = '/src/assets/images/module_commute_transit_1798484628574.jpg';

export const PublicLanding: React.FC<PublicLandingProps> = ({
  overview,
  loading,
  error,
  onRetry,
  onOpenWorkspace,
}) => {
  const { kalingaUser, signIn, signingIn, authError } = useAuth();
  const [directoryTab, setDirectoryTab] = useState<'agencies' | 'commodities' | 'transport' | 'hotlines'>('agencies');
  const [searchQuery, setSearchQuery] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [marketImgFailed, setMarketImgFailed] = useState(false);
  const [transitImgFailed, setTransitImgFailed] = useState(false);

  const handlePrimaryAuthAction = async () => {
    if (kalingaUser) {
      onOpenWorkspace('overview');
      return;
    }
    const ok = await signIn();
    if (ok) {
      onOpenWorkspace('overview');
    }
  };

  const q = searchQuery.trim().toLowerCase();

  const filteredAgencies = useMemo(() => {
    const list = overview?.agencies ?? [];
    if (!q) return list;
    return list.filter(
      (a) =>
        a.acronym.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.mandate.toLowerCase().includes(q),
    );
  }, [overview, q]);

  const filteredCommodities = useMemo(() => {
    const list = overview?.commodityCategories ?? [];
    if (!q) return list;
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
    );
  }, [overview, q]);

  const filteredModes = useMemo(() => {
    const list = overview?.transportModes ?? [];
    if (!q) return list;
    return list.filter(
      (m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q),
    );
  }, [overview, q]);

  const filteredHotlines = useMemo(() => {
    const list = overview?.emergencyContacts ?? [];
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.agency.toLowerCase().includes(q) ||
        c.contactNumber.toLowerCase().includes(q),
    );
  }, [overview, q]);

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#172033]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="font-display text-lg font-extrabold tracking-tight text-[#173B70] whitespace-nowrap shrink-0"
          >
            KALINGA
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#services" className="transition-colors hover:text-[#173B70] whitespace-nowrap shrink-0">
              Services
            </a>
            <a href="#commute-tool" className="transition-colors hover:text-[#173B70] whitespace-nowrap shrink-0">
              Commute
            </a>
            <a href="#directories" className="transition-colors hover:text-[#173B70] whitespace-nowrap shrink-0">
              Directories
            </a>
            <a href="#alerts" className="transition-colors hover:text-[#173B70] whitespace-nowrap shrink-0">
              Alerts
            </a>
            <a href="#about" className="transition-colors hover:text-[#173B70] whitespace-nowrap shrink-0">
              About
            </a>
          </nav>

          <button
            type="button"
            onClick={handlePrimaryAuthAction}
            disabled={signingIn}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#173B70] px-4 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#102A52] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            {kalingaUser ? 'Open Workspace' : signingIn ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
            {authError && (
              <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {authError}
              </div>
            )}

            <div className="grid items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="text-xs font-semibold tracking-wide text-[#2563EB]">
                  Philippine civic-tech platform
                </p>
                <h1
                  className="mt-3 max-w-xl font-display text-4xl font-bold leading-[1.1] tracking-tight text-[#172033] sm:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  Everyday struggles deserve smarter solutions.
                </h1>
                <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600">
                  KALINGA brings daily commuting calculators, commodity price tracking, private household budgeting, community incident monitoring, and verified government service directories into one clear platform built for Filipino households.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={handlePrimaryAuthAction}
                    disabled={signingIn}
                    className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#173B70] px-6 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#102A52] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                  >
                    {kalingaUser ? 'Go to Citizen Dashboard' : signingIn ? 'Connecting...' : 'Sign In with Google'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <a
                    href="#commute-tool"
                    className="inline-flex h-12 items-center px-3 text-sm font-semibold text-[#173B70] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
                  >
                    Try commute estimator
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-200 bg-[#173B70]">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_IMG}
                      alt="Elevated commuter train gliding past Quezon City civic architecture at golden hour in Metro Manila"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-gradient-to-br from-[#173B70] to-[#102A52] p-8 text-center text-white">
                      <Compass className="h-10 w-10 text-[#F5B942]" />
                      <p className="mt-3 font-display text-lg font-semibold">Built for daily Filipino life</p>
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#102A52]/85 via-[#102A52]/35 to-transparent p-5">
                    <p className="text-xs font-medium text-[#F5B942]">Built for communities across the Philippines</p>
                    <p className="mt-0.5 text-sm font-medium text-white">
                      Private household tools paired with public, source-attributed reference data.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-width reference strip backed by PostgreSQL counts */}
            <div className="mt-12 grid grid-cols-2 gap-6 border-t border-slate-200 pt-8 md:grid-cols-4">
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
                  {loading ? '—' : (overview?.stats.agenciesCount ?? 0)}
                </p>
                <p className="mt-1 text-sm font-medium text-[#172033]">Official agencies</p>
                <p className="text-xs text-slate-500">DSWD, DOLE, SSS, PhilHealth & more</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
                  {loading ? '—' : (overview?.stats.commodityCategoriesCount ?? 0)}
                </p>
                <p className="mt-1 text-sm font-medium text-[#172033]">Commodity categories</p>
                <p className="text-xs text-slate-500">Historical price records preserved</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
                  {loading ? '—' : (overview?.stats.transportModesCount ?? 0)}
                </p>
                <p className="mt-1 text-sm font-medium text-[#172033]">Transport modes</p>
                <p className="text-xs text-slate-500">Jeepney, rail, bus, UV & feeder routes</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[#173B70]">
                  {loading ? '—' : (overview?.stats.incidentCategoriesCount ?? 0)}
                </p>
                <p className="mt-1 text-sm font-medium text-[#172033]">Incident categories</p>
                <p className="text-xs text-slate-500">Moderated, approximate-area alerts</p>
              </div>
            </div>
          </div>
        </section>

        {/* Module Showcase — Asymmetric Bento */}
        <section id="services" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#172033]" style={{ textWrap: 'balance' }}>
              Five civic modules built around everyday household needs
            </h2>
            <p className="mt-3 text-base text-slate-600">
              All core tables, role permissions, and API boundaries are live in PostgreSQL. Personal financial entries stay strictly private to their owner.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-12">
            {/* Commute Survival — Visual Card */}
            <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-6">
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100">
                {!transitImgFailed ? (
                  <img
                    src={TRANSIT_IMG}
                    alt="Commuters walking along an elevated transit station platform in morning light"
                    referrerPolicy="no-referrer"
                    onError={() => setTransitImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center bg-slate-100 text-[#173B70]">
                    <Compass className="h-8 w-8" />
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs text-slate-500">01. Commute Survival · Daily & monthly planner</p>
                <h3 className="mt-2 font-display text-xl font-bold text-[#172033]">
                  Understand your real transportation budget
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
                  Calculate one-way and round-trip expenses across jeepneys, rail lines, buses, UV Express, and feeder modes. Save routes and track monthly commute spending privately.
                </p>
              </div>
            </article>

            {/* Presyo Tracker — Visual Card */}
            <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-6">
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100">
                {!marketImgFailed ? (
                  <img
                    src={MARKET_IMG}
                    alt="Filipino public market stall displaying sacks of white rice, eggs, and fresh vegetables"
                    referrerPolicy="no-referrer"
                    onError={() => setMarketImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center bg-slate-100 text-[#173B70]">
                    <ShoppingBasket className="h-8 w-8" />
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-xs text-slate-500">02. Presyo Tracker · Historical transparency</p>
                <h3 className="mt-2 font-display text-xl font-bold text-[#172033]">
                  Compare essentials without overwriting history
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
                  Every price observation preserves its date, source classification, and verification status. No fabricated current prices are seeded into the database.
                </p>
              </div>
            </article>

            {/* Three typographic module cards */}
            <article className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-[#173B70]/8 text-[#173B70]">
                <Wallet className="h-5 w-5" />
              </div>
              <p className="text-xs text-slate-500">03. Sahod & Budget Manager</p>
              <h3 className="mt-1.5 font-display text-lg font-bold text-[#172033]">Private pay & household tracking</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Built with PostgreSQL DECIMAL precision and dated contribution rules for SSS, PhilHealth, and Pag-IBIG estimates. Never exposed on public or unrestricted admin routes.
              </p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-[#173B70]/8 text-[#173B70]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <p className="text-xs text-slate-500">04. Bantay Bayan</p>
              <h3 className="mt-1.5 font-display text-lg font-bold text-[#172033]">Community reports & hotlines</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Supports Flooding, Road Closure, Power/Water Interruption, and Weather advisories with moderator review and approximate neighborhood areas to protect home privacy.
              </p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-[#173B70]/8 text-[#173B70]">
                <Landmark className="h-5 w-5" />
              </div>
              <p className="text-xs text-slate-500">05. Ayuda at Serbisyo Finder</p>
              <h3 className="mt-1.5 font-display text-lg font-bold text-[#172033]">Official public-service directory</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Centralizes official links for DSWD, DOLE, SSS, PhilHealth, Pag-IBIG, BIR, DTI, and LGUs with verification dates and zero fabricated program requirements.
              </p>
            </article>
          </div>
        </section>

        {/* Live Commute Calculator Section */}
        <section id="commute-tool" className="border-y border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <CommuteCalculator modes={overview?.transportModes ?? []} />
          </div>
        </section>

        {/* Public Reference Directories */}
        <section id="directories" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#172033]">
                Public Reference Directories
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Loaded directly from the KALINGA PostgreSQL database. Source-attributed baseline records only.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search directory..."
                aria-label="Search public directory"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-[#172033] focus:border-[#2563EB] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/20"
              />
            </div>
          </div>

          {/* Interactive Filter Tabs */}
          <div className="mt-6 flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1 sm:w-fit">
            {[
              { id: 'agencies', label: 'Government Agencies' },
              { id: 'commodities', label: 'Commodity Categories' },
              { id: 'transport', label: 'Transport Modes' },
              { id: 'hotlines', label: 'Emergency Hotlines' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDirectoryTab(tab.id as typeof directoryTab)}
                className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  directoryTab === tab.id
                    ? 'bg-white text-[#173B70] shadow-xs'
                    : 'text-slate-600 hover:text-[#172033]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
              <span>{error}</span>
              <button
                type="button"
                onClick={onRetry}
                className="rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-red-700 border border-red-200 hover:bg-red-100"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
              ))}
            </div>
          ) : (
            <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {directoryTab === 'agencies' && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-5 py-3">Agency</th>
                        <th className="px-5 py-3">Mandate</th>
                        <th className="px-5 py-3">Hotline</th>
                        <th className="px-5 py-3">Verified</th>
                        <th className="px-5 py-3 text-right">Official site</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAgencies.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-4 align-top">
                            <p className="font-semibold text-[#173B70]">{a.acronym}</p>
                            <p className="text-xs text-slate-500">{a.name}</p>
                          </td>
                          <td className="max-w-md px-5 py-4 align-top text-slate-600">{a.mandate}</td>
                          <td className="px-5 py-4 align-top font-mono text-xs tabular-nums text-[#172033]">
                            {a.hotline || '—'}
                          </td>
                          <td className="px-5 py-4 align-top font-mono text-xs tabular-nums text-slate-500">
                            {a.lastVerifiedAt}
                          </td>
                          <td className="px-5 py-4 text-right align-top">
                            <a
                              href={a.officialWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                            >
                              Visit
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </td>
                        </tr>
                      ))}
                      {filteredAgencies.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                            No agencies match your search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {directoryTab === 'commodities' && (
                <div className="divide-y divide-slate-100">
                  {filteredCommodities.map((c) => (
                    <div key={c.id} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-semibold text-[#172033]">{c.name}</p>
                        <p className="text-sm text-slate-600">{c.description}</p>
                      </div>
                      <span className="text-xs text-slate-500 whitespace-nowrap">0 verified prices logged</span>
                    </div>
                  ))}
                  {filteredCommodities.length === 0 && (
                    <p className="px-5 py-10 text-center text-sm text-slate-500">No commodity categories match your search.</p>
                  )}
                </div>
              )}

              {directoryTab === 'transport' && (
                <div className="divide-y divide-slate-100">
                  {filteredModes.map((m) => (
                    <div key={m.id} className="grid gap-2 px-5 py-4 md:grid-cols-12 md:items-center">
                      <div className="md:col-span-4">
                        <p className="font-semibold text-[#172033]">{m.name}</p>
                      </div>
                      <p className="text-sm text-slate-600 md:col-span-5">{m.description}</p>
                      <p className="text-xs text-slate-500 md:col-span-3 md:text-right">{m.fareNote}</p>
                    </div>
                  ))}
                  {filteredModes.length === 0 && (
                    <p className="px-5 py-10 text-center text-sm text-slate-500">No transport modes match your search.</p>
                  )}
                </div>
              )}

              {directoryTab === 'hotlines' && (
                <div className="divide-y divide-slate-100">
                  {filteredHotlines.map((h) => (
                    <div key={h.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-semibold text-[#172033]">{h.name}</p>
                        <p className="text-xs text-slate-500">
                          {h.agency} · {h.scope} · Verified {h.lastVerifiedAt}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-[#173B70]">
                          <Phone className="h-3.5 w-3.5" />
                          {h.contactNumber}
                        </span>
                        {h.officialUrl && (
                          <a
                            href={h.officialUrl}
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
                  {filteredHotlines.length === 0 && (
                    <p className="px-5 py-10 text-center text-sm text-slate-500">No hotlines match your search.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Honest Empty States for Community Alerts & Verified Programs */}
        <section id="alerts" className="border-t border-slate-200 bg-white py-16">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
            <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-6">
              <p className="text-xs font-medium text-slate-500">Bantay Bayan · Active advisories</p>
              <h3 className="mt-1.5 font-display text-xl font-bold text-[#172033]">Community Alerts</h3>
              {(overview?.activeAlerts.length ?? 0) === 0 ? (
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  No active emergency announcements are currently published. KALINGA does not seed placeholder alerts or act as an official emergency response authority—call <span className="font-mono font-semibold text-[#173B70]">911</span> for urgent assistance.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-200">
                  {overview?.activeAlerts.map((alert) => (
                    <li key={alert.id} className="py-3">
                      <p className="font-semibold text-[#172033]">{alert.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {alert.affectedArea} · {alert.officialSource}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">{alert.summary}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F7F9FC] p-6">
              <p className="text-xs font-medium text-slate-500">Presyo Tracker · Verified prices</p>
              <h3 className="mt-1.5 font-display text-xl font-bold text-[#172033]">Essential Price Index</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {overview?.stats.verifiedPricesCount
                  ? `${overview.stats.verifiedPricesCount} verified price observations recorded.`
                  : 'Zero current price observations have been published yet. Sign in to submit an observation—moderators verify community reports before adding them to the immutable historical ledger so outdated or sample numbers are never shown as current prices.'}
              </p>
            </div>
          </div>
        </section>

        {/* About & Privacy Commitment */}
        <section id="about" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-8 rounded-xl border border-slate-200 bg-[#173B70] p-8 text-white lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5B942]">
                <ShieldCheck className="h-4 w-4" />
                Privacy-first architecture
              </div>
              <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl" style={{ textWrap: 'balance' }}>
                Built with role-based access control and isolated household finances
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-200">
                Sign-in tokens are verified server-side on every request and never stored in localStorage. Private salary profiles, budgets, and transactions belong strictly to their authenticated owner and are never exposed on public endpoints.
              </p>
            </div>
            <div className="flex lg:col-span-4 lg:justify-end">
              <button
                type="button"
                onClick={handlePrimaryAuthAction}
                disabled={signingIn}
                className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#F5B942] px-6 text-sm font-bold text-[#172033] whitespace-nowrap shrink-0 transition-colors hover:bg-[#eab034] disabled:opacity-60"
              >
                {kalingaUser ? 'Open Your Workspace' : 'Create Citizen Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <span className="font-display font-bold text-[#173B70]">KALINGA</span>
            <span className="mx-2 text-slate-300">·</span>
            <span>Everyday struggles deserve smarter solutions.</span>
          </div>
          <p className="text-xs text-slate-500">
            Independent civic-tech platform · Not an official government agency or emergency responder.
          </p>
        </div>
      </footer>
    </div>
  );
};
