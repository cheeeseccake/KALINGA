import React, { useState } from 'react';
import { Check, CheckCheck, Trash2 } from 'lucide-react';
import type { NotificationItem } from '../types/kalinga.ts';

interface NotificationsPanelProps {
  notifications: NotificationItem[];
  loading: boolean;
  filter: 'all' | 'unread';
  onFilterChange: (next: 'all' | 'unread') => void;
  onMarkRead: (id: number) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  notifications,
  loading,
  filter,
  onFilterChange,
  onMarkRead,
  onMarkAllRead,
  onDelete,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleConfirmDelete = async (id: number) => {
    await onDelete(id);
    setConfirmDeleteId(null);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-[#172033]">Notifications Center</h1>
          <p className="mt-1 text-sm text-slate-600">
            Personal account notices and future local advisory updates scoped exclusively to your account.
          </p>
        </div>

        <button
          type="button"
          onClick={onMarkAllRead}
          disabled={unreadCount === 0}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-[#173B70] whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CheckCheck className="h-4 w-4" />
          Mark all read
        </button>
      </div>

      {/* Interactive segmented filter */}
      <div className="mt-6 flex w-fit gap-1 rounded-lg bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => onFilterChange('all')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            filter === 'all' ? 'bg-white text-[#173B70] shadow-xs' : 'text-slate-600 hover:text-[#172033]'
          }`}
        >
          All
        </button>
        <button
          type="button"
          onClick={() => onFilterChange('unread')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            filter === 'unread' ? 'bg-white text-[#173B70] shadow-xs' : 'text-slate-600 hover:text-[#172033]'
          }`}
        >
          Unread
        </button>
      </div>

      {loading ? (
        <div className="mt-6 space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-[#F7F9FC] p-10 text-center">
          <p className="text-sm font-semibold text-[#172033]">
            {filter === 'unread' ? 'No unread notifications' : 'Your inbox is empty'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {filter === 'unread'
              ? 'Switch to All to review previously read notices.'
              : 'Account activity notices and verified community alerts will appear here.'}
          </p>
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-slate-100">
          {notifications.map((n) => (
            <li key={n.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#172033]">
                  {n.title}
                  <span className="ml-2 text-xs font-normal text-slate-400">
                    · {n.category}{!n.isRead ? ' · Unread' : ''}
                  </span>
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{n.body}</p>
                <p className="mt-1.5 font-mono text-xs tabular-nums text-slate-400">
                  {formatDateTime(n.createdAt)}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(n.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Read
                  </button>
                )}

                {confirmDeleteId === n.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleConfirmDelete(n.id)}
                      className="h-8 rounded-md bg-red-600 px-2.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(n.id)}
                    aria-label="Delete notification"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
