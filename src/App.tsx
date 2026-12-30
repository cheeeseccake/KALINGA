/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './providers/AuthProvider.tsx';
import { PublicLanding } from './components/PublicLanding.tsx';
import { CitizenWorkspace } from './components/CitizenWorkspace.tsx';
import { ToastBanner, type ToastMessage } from './components/Toast.tsx';
import { readJsonResponse } from './lib/http.ts';
import type { PublicOverviewData } from './types/kalinga.ts';

const KalingaShell: React.FC = () => {
  const { kalingaUser, loading: authLoading } = useAuth();
  const [view, setView] = useState<'public' | 'workspace'>('public');
  const [workspaceSection, setWorkspaceSection] = useState<string>('overview');
  const [overview, setOverview] = useState<PublicOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((tone: 'success' | 'error', text: string) => {
    setToast({ id: String(Date.now()), tone, text });
  }, []);

  const loadPublicOverview = useCallback(async () => {
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const response = await fetch('/api/v1/public/overview');
      const data = await readJsonResponse<PublicOverviewData>(
        response,
        'Could not load public directories.',
      );
      setOverview(data);
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Unable to reach KALINGA API.');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    loadPublicOverview();
  }, [loadPublicOverview]);

  useEffect(() => {
    if (!authLoading && !kalingaUser && view === 'workspace') {
      setView('public');
    }
  }, [authLoading, kalingaUser, view]);

  const handleOpenWorkspace = (section = 'overview') => {
    setWorkspaceSection(section);
    setView('workspace');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <>
      {view === 'workspace' && kalingaUser ? (
        <CitizenWorkspace
          initialSection={workspaceSection}
          overview={overview}
          onBackHome={() => setView('public')}
          onToast={showToast}
        />
      ) : (
        <PublicLanding
          overview={overview}
          loading={loadingOverview}
          error={overviewError}
          onRetry={loadPublicOverview}
          onOpenWorkspace={handleOpenWorkspace}
        />
      )}
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <KalingaShell />
    </AuthProvider>
  );
}
