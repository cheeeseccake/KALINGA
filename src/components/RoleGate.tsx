import React from 'react';
import { Lock } from 'lucide-react';
import { useAuth } from '../providers/AuthProvider.tsx';

interface RoleGateProps {
  allowedRoles: string[];
  title: string;
  description: string;
  children: React.ReactNode;
}

export const RoleGate: React.FC<RoleGateProps> = ({
  allowedRoles,
  title,
  description,
  children,
}) => {
  const { kalingaUser, hasRole } = useAuth();
  const granted = allowedRoles.some((slug) => hasRole(slug));

  if (!granted) {
    const currentRoles = kalingaUser?.roles.map((r) => r.name).join(', ') || 'None';
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 md:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-800">
            <Lock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-[#172033]">{title}</h1>
            <p className="mt-1 text-sm text-slate-600">{description}</p>
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-semibold">Restricted area</p>
              <p className="mt-1 leading-relaxed">
                This section requires one of the following roles: <span className="font-semibold">{allowedRoles.join(', ')}</span>.
                Your account currently holds: <span className="font-semibold">{currentRoles}</span>.
                All restricted API routes independently enforce HTTP 403 on the server.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
