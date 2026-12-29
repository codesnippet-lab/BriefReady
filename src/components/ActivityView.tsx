import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { ActivityItem, BriefRecord } from '../types/brief';
import { formatDate, formatRelativeTime } from '../lib/format';

interface ActivityViewProps {
  activity: ActivityItem[];
  briefs: BriefRecord[];
  onOpenBrief: (brief: BriefRecord) => void;
}

type FilterMode = 'ALL' | 'ANALYZED' | 'UPDATED' | 'RENAMED' | 'DELETED';

export function ActivityView({ activity, briefs, onOpenBrief }: ActivityViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('ALL');

  const filtered = useMemo(() => {
    return activity.filter((entry) => {
      const actionLower = entry.action.toLowerCase();
      if (filter === 'ANALYZED' && !actionLower.includes('analyz') && !actionLower.includes('seed')) return false;
      if (filter === 'UPDATED' && !actionLower.includes('updat')) return false;
      if (filter === 'RENAMED' && !actionLower.includes('renam')) return false;
      if (filter === 'DELETED' && !actionLower.includes('delet')) return false;

      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        entry.briefTitle.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q)
      );
    });
  }, [activity, filter, query]);

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-[#192236]">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Workspace Activity
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Real audit log of brief analyses, edits, renames, and deletions recorded in SQLite.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter activity..."
            className="w-full pl-10 pr-4 py-2 rounded-lg text-sm bg-white dark:bg-[#0C111E] border border-slate-200 dark:border-[#1A243A] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#101728] w-fit">
          {(['ALL', 'ANALYZED', 'UPDATED', 'RENAMED', 'DELETED'] as FilterMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilter(mode)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                filter === mode
                  ? 'bg-white dark:bg-[#1C2740] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {mode === 'ALL'
                ? 'All'
                : mode.charAt(0) + mode.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#0C111E] border border-slate-200 dark:border-[#1A243A] text-center text-sm text-slate-500 dark:text-slate-400">
          No matching activity entries recorded yet.
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#0C111E] border border-slate-200 dark:border-[#1A243A] divide-y divide-slate-100 dark:divide-[#151F33]">
          {filtered.map((entry) => {
            const linkedBrief = entry.briefId ? briefs.find((b) => b.id === entry.briefId) : undefined;
            return (
              <div
                key={entry.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {entry.action}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    {linkedBrief ? (
                      <button
                        type="button"
                        onClick={() => onOpenBrief(linkedBrief)}
                        className="text-blue-600 dark:text-[#60A5FA] hover:underline truncate"
                      >
                        {entry.briefTitle}
                      </button>
                    ) : (
                      <span className="text-slate-600 dark:text-slate-400 truncate">
                        {entry.briefTitle}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {entry.detail}
                  </p>
                </div>

                <div className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0 sm:text-right">
                  <span>{formatRelativeTime(entry.createdAt)}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="hidden sm:inline">{formatDate(entry.createdAt)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
