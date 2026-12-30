import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, ExternalLink, Phone, Search, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { readJsonResponse, readJsonSafely } from '../lib/http.ts';
import type { AssistanceProgramItem, GovernmentAgency } from '../types/kalinga.ts';

interface AyudaFinderPanelProps {
  agencies: GovernmentAgency[];
  onToast: (tone: 'success' | 'error', text: string) => void;
  onSavedChange?: () => void;
}

type TabId = 'programs' | 'saved' | 'agencies';

function getSafeHttpUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const AyudaFinderPanel: React.FC<AyudaFinderPanelProps> = ({
  agencies: initialAgencies,
  onToast,
  onSavedChange,
}) => {
  const [tab, setTab] = useState<TabId>('programs');
  const [programs, setPrograms] = useState<AssistanceProgramItem[]>([]);
  const [savedPrograms, setSavedPrograms] = useState<AssistanceProgramItem[]>([]);
  const [agencies, setAgencies] = useState<GovernmentAgency[]>(initialAgencies);

  const [programSearch, setProgramSearch] = useState('');
  const [agencyFilter, setAgencyFilter] = useState('');
  const [agencySearch, setAgencySearch] = useState('');

  const [loadingPrograms, setLoadingPrograms] = useState(true);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [loadingAgencies, setLoadingAgencies] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [selectedProgram, setSelectedProgram] = useState<AssistanceProgramItem | null>(null);

  useEffect(() => {
    if (initialAgencies.length > 0 && agencies.length === 0) {
      setAgencies(initialAgencies);
    }
  }, [initialAgencies, agencies.length]);

  const savedIds = useMemo(() => new Set(savedPrograms.map((p) => p.id)), [savedPrograms]);

  const loadPrograms = useCallback(async () => {
    setLoadingPrograms(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (agencyFilter) params.set('agencyId', agencyFilter);
      if (programSearch.trim()) params.set('search', programSearch.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/v1/assistance-programs${qs}`);
      const body = await readJsonResponse<{ programs?: AssistanceProgramItem[] }>(
        res,
        'Unable to load published assistance programs.',
      );
      setPrograms(body.programs ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load assistance programs.');
    } finally {
      setLoadingPrograms(false);
    }
  }, [agencyFilter, programSearch]);

  const loadSaved = useCallback(async () => {
    setLoadingSaved(true);
    try {
      const res = await authFetch('/api/v1/saved-programs');
      if (res.ok) {
        const body = await readJsonSafely<{ programs?: AssistanceProgramItem[] }>(res);
        setSavedPrograms(body?.programs ?? []);
      }
    } catch (err) {
      console.error('Failed to load saved programs:', err);
    } finally {
      setLoadingSaved(false);
    }
  }, []);

  const loadAgencies = useCallback(async () => {
    setLoadingAgencies(true);
    try {
      const qs = agencySearch.trim() ? `?search=${encodeURIComponent(agencySearch.trim())}` : '';
      const res = await fetch(`/api/v1/agencies${qs}`);
      if (res.ok) {
        const body = await readJsonSafely<{ agencies?: GovernmentAgency[] }>(res);
        setAgencies(body?.agencies ?? []);
      }
    } catch (err) {
      console.error('Failed to load agencies:', err);
    } finally {
      setLoadingAgencies(false);
    }
  }, [agencySearch]);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadPrograms();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadPrograms]);

  useEffect(() => {
    if (tab === 'agencies') {
      const timer = window.setTimeout(() => {
        loadAgencies();
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [tab, loadAgencies]);

  const handleToggleSave = async (program: AssistanceProgramItem) => {
    const alreadySaved = savedIds.has(program.id);
    setTogglingId(program.id);
    try {
      if (alreadySaved) {
        const res = await authFetch(`/api/v1/saved-programs/${program.id}`, { method: 'DELETE' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Could not remove saved program.');
        setSavedPrograms((prev) => prev.filter((item) => item.id !== program.id));
        onToast('success', 'Program removed from your saved list.');
      } else {
        const res = await authFetch('/api/v1/saved-programs', {
          method: 'POST',
          body: JSON.stringify({ programId: program.id }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Could not save program.');
        await loadSaved();
        onToast('success', 'Program saved to your list.');
      }
      onSavedChange?.();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to update saved program.');
    } finally {
      setTogglingId(null);
    }
  };

  const renderProgramRow = (program: AssistanceProgramItem, showSavedDate = false) => {
    const isSaved = savedIds.has(program.id);
    const safeUrl = getSafeHttpUrl(program.officialSourceUrl);
    return (
      <div key={program.id} className="px-5 py-4 transition-colors hover:bg-slate-50/70">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-500">
              <span className="font-semibold text-[#173B70]">{program.agencyAcronym}</span>
              <span aria-hidden="true"> · </span>
              <span>Verified {program.lastVerifiedAt}</span>
              {program.deadlineNote && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{program.deadlineNote}</span>
                </>
              )}
              {showSavedDate && program.savedAt && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">Saved {program.savedAt.slice(0, 10)}</span>
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setSelectedProgram(program)}
              className="mt-1 text-left font-display text-base font-semibold text-[#172033] hover:text-[#2563EB]"
            >
              {program.title}
            </button>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{program.summary}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedProgram(program)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-[#172033] whitespace-nowrap hover:bg-slate-50"
            >
              View details
            </button>
            <button
              type="button"
              disabled={togglingId === program.id}
              onClick={() => handleToggleSave(program)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-60 ${
                isSaved
                  ? 'border border-[#173B70]/25 bg-[#173B70]/5 text-[#173B70] hover:bg-[#173B70]/10'
                  : 'bg-[#173B70] text-white hover:bg-[#102A52]'
              }`}
            >
              {isSaved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
              {isSaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>

        {safeUrl && (
          <div className="mt-2">
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Official source notice
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172033]">Ayuda at Serbisyo Finder</h1>
        <p className="mt-1 text-sm text-slate-600">
          Directory of verified Philippine government agencies and published assistance programs. Always confirm eligibility, deadlines, and document checklists directly on the official agency website.
        </p>
      </div>

      <div className="flex w-fit flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1">
        {[
          { id: 'programs', label: 'Published Programs' },
          { id: 'saved', label: `Saved (${savedPrograms.length})` },
          { id: 'agencies', label: 'Agencies Directory' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as TabId)}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap tabular-nums transition-colors ${
              tab === item.id ? 'bg-white text-[#173B70] shadow-xs' : 'text-slate-600 hover:text-[#172033]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* PUBLISHED PROGRAMS */}
      {tab === 'programs' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={programSearch}
                onChange={(e) => setProgramSearch(e.target.value)}
                placeholder="Search by program name, eligibility, or agency..."
                aria-label="Search published assistance programs"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <select
              value={agencyFilter}
              onChange={(e) => setAgencyFilter(e.target.value)}
              aria-label="Filter programs by government agency"
              className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#2563EB] focus:outline-none sm:w-64"
            >
              <option value="">All government agencies</option>
              {initialAgencies.map((agency) => (
                <option key={agency.id} value={agency.id}>
                  {agency.acronym} — {agency.name}
                </option>
              ))}
            </select>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[#172033]">Verified Assistance Listings</h2>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {programs.length} {programs.length === 1 ? 'listing' : 'listings'}
              </span>
            </div>

            {loadingPrograms ? (
              <div className="divide-y divide-slate-100">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="space-y-2 px-5 py-4">
                    <div className="h-3 w-36 rounded bg-slate-200/70" />
                    <div className="h-4 w-72 rounded bg-slate-200/70" />
                    <div className="h-3 w-full max-w-xl rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : programs.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-semibold text-[#172033]">No published assistance programs yet</p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  {programSearch.trim() || agencyFilter
                    ? 'No verified listings matched your current search or agency filter.'
                    : 'KALINGA does not display unverified or placeholder assistance programs. Published advisories added by administrators from official government sources will appear here.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  {(programSearch.trim() || agencyFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        setProgramSearch('');
                        setAgencyFilter('');
                      }}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-[#172033] hover:bg-slate-50"
                    >
                      Clear filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab('agencies')}
                    className="h-9 rounded-lg bg-[#173B70] px-4 text-xs font-semibold text-white hover:bg-[#102A52]"
                  >
                    Browse official agencies
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">{programs.map((p) => renderProgramRow(p))}</div>
            )}
          </div>
        </div>
      )}

      {/* SAVED PROGRAMS */}
      {tab === 'saved' && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-[#172033]">Your Saved Assistance Programs</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">{savedPrograms.length}</span>
          </div>

          {loadingSaved ? (
            <p className="p-8 text-center text-sm text-slate-500">Loading saved programs...</p>
          ) : savedPrograms.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-[#172033]">You have no saved programs</p>
              <p className="mt-1 text-xs text-slate-500">
                Bookmark verified assistance programs to keep eligibility requirements and official application links handy.
              </p>
              <button
                type="button"
                onClick={() => setTab('programs')}
                className="mt-4 h-9 rounded-lg bg-[#173B70] px-4 text-xs font-semibold text-white hover:bg-[#102A52]"
              >
                Browse programs
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {savedPrograms.map((p) => renderProgramRow(p, true))}
            </div>
          )}
        </div>
      )}

      {/* AGENCIES DIRECTORY */}
      {tab === 'agencies' && (
        <div className="space-y-5">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={agencySearch}
              onChange={(e) => setAgencySearch(e.target.value)}
              placeholder="Search agency acronym, name, or mandate..."
              aria-label="Search government agencies"
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-[#172033]">Official Philippine Government Agencies</h2>
              <span className="font-mono text-xs tabular-nums text-slate-500">{agencies.length}</span>
            </div>

            {loadingAgencies ? (
              <p className="p-8 text-center text-sm text-slate-500">Loading directory...</p>
            ) : agencies.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-semibold text-[#172033]">No matching agencies found</p>
                <button
                  type="button"
                  onClick={() => setAgencySearch('')}
                  className="mt-3 text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Reset search
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {agencies.map((agency) => {
                  const safeUrl = getSafeHttpUrl(agency.officialWebsite);
                  return (
                    <div
                      key={agency.id}
                      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-sm font-semibold text-[#172033]">
                          <span className="text-[#173B70]">{agency.acronym}</span>
                          <span aria-hidden="true" className="mx-1.5 font-normal text-slate-400">·</span>
                          <span>{agency.name}</span>
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{agency.mandate}</p>
                        <p className="mt-1.5 text-xs text-slate-500">
                          {agency.hotline ? (
                            <>
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#173B70]">
                                <Phone className="h-3 w-3" />
                                {agency.hotline}
                              </span>
                              <span aria-hidden="true"> · </span>
                            </>
                          ) : null}
                          <span className="tabular-nums">Verified {agency.lastVerifiedAt}</span>
                        </p>
                      </div>

                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold whitespace-nowrap text-[#2563EB] hover:bg-slate-50"
                        >
                          Official website
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {selectedProgram && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A52]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ayuda-detail-title"
          onClick={() => setSelectedProgram(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  <span className="font-semibold text-[#173B70]">{selectedProgram.agencyAcronym}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{selectedProgram.agencyName}</span>
                </p>
                <h2 id="ayuda-detail-title" className="mt-1 font-display text-xl font-bold text-[#172033]">
                  {selectedProgram.title}
                </h2>
                <p className="mt-1 text-xs tabular-nums text-slate-500">
                  Last verified {selectedProgram.lastVerifiedAt}
                  {selectedProgram.deadlineNote ? ` · ${selectedProgram.deadlineNote}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProgram(null)}
                aria-label="Close program details"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#172033]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 py-5 text-sm leading-relaxed text-slate-700">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#172033]">Overview</h3>
                <p className="mt-1 whitespace-pre-line">{selectedProgram.summary}</p>
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold text-[#172033]">Eligibility</h3>
                <p className="mt-1 whitespace-pre-line">{selectedProgram.eligibility}</p>
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold text-[#172033]">Requirements</h3>
                <p className="mt-1 whitespace-pre-line">{selectedProgram.requirements}</p>
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold text-[#172033]">How to Apply</h3>
                <p className="mt-1 whitespace-pre-line">{selectedProgram.applicationInstructions}</p>
              </div>
              {selectedProgram.agencyHotline && (
                <p className="text-xs text-slate-600">
                  Agency hotline:{' '}
                  <span className="font-mono font-semibold tabular-nums text-[#173B70]">
                    {selectedProgram.agencyHotline}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              {getSafeHttpUrl(selectedProgram.officialSourceUrl) ? (
                <a
                  href={getSafeHttpUrl(selectedProgram.officialSourceUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Open official source
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <span className="text-xs text-slate-500">Official link unavailable</span>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={togglingId === selectedProgram.id}
                  onClick={() => handleToggleSave(selectedProgram)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition-colors ${
                    savedIds.has(selectedProgram.id)
                      ? 'border border-[#173B70]/25 bg-[#173B70]/5 text-[#173B70] hover:bg-[#173B70]/10'
                      : 'bg-[#173B70] text-white hover:bg-[#102A52]'
                  }`}
                >
                  {savedIds.has(selectedProgram.id) ? (
                    <>
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-3.5 w-3.5" />
                      Save program
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProgram(null)}
                  className="h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
