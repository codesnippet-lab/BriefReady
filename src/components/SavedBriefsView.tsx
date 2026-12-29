import { useState } from 'react';
import { Download, ExternalLink, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { BriefRecord } from '../types/brief';
import { formatDate } from '../lib/format';

interface SavedBriefsViewProps {
  briefs: BriefRecord[];
  loading: boolean;
  onOpenBrief: (brief: BriefRecord) => void;
  onRenameBrief: (id: string, newTitle: string) => void;
  onDeleteBrief: (id: string) => void;
  onExportPdf: (brief: BriefRecord) => void;
  onCreateNew: () => void;
}

export function SavedBriefsView({
  briefs,
  loading,
  onOpenBrief,
  onRenameBrief,
  onDeleteBrief,
  onExportPdf,
  onCreateNew,
}: SavedBriefsViewProps) {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = briefs.filter((b) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.clientName.toLowerCase().includes(q) ||
      b.originalMessage.toLowerCase().includes(q)
    );
  });

  const submitRename = (id: string) => {
    const next = draftTitle.trim();
    if (next) {
      onRenameBrief(id, next);
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#1E2A42]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Saved Briefs
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            All projects persisted in SQLite. Reopen, rename, export PDF, or remove records at any time.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          New Brief
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by project, client, or message text..."
          className="w-full pl-10 pr-4 py-2.5 rounded-lg text-sm bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#24324B] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
        />
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-slate-200/70 dark:bg-[#141D2F]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {briefs.length === 0 ? 'No saved briefs yet' : 'No briefs match your search'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {briefs.length === 0
              ? 'Analyze a client message to create your first saved project brief.'
              : 'Try a different keyword or clear the search box.'}
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] divide-y divide-slate-100 dark:divide-[#1A253B] overflow-hidden">
          {filtered.map((brief) => {
            const isEditing = editingId === brief.id;
            const isConfirming = confirmDeleteId === brief.id;

            return (
              <div
                key={brief.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#152038] transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  {isEditing ? (
                    <input
                      type="text"
                      autoFocus
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onBlur={() => submitRename(brief.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') submitRename(brief.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-full max-w-md px-2.5 py-1 rounded text-sm font-semibold bg-white dark:bg-[#0D1424] border border-blue-500 text-slate-900 dark:text-slate-100"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenBrief(brief)}
                      className="text-left text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 truncate block max-w-full"
                    >
                      {brief.title}
                    </button>
                  )}

                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {brief.clientName}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {formatDate(brief.updatedAt)}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {brief.analysisSource === 'gemini_ai' ? 'Gemini AI' : 'Fallback analyzer'}
                  </p>

                  <p className="text-xs text-slate-500 dark:text-slate-500 truncate max-w-2xl">
                    “{brief.originalMessage}”
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0">
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {brief.stats.confirmed}C
                    </span>
                    <span className="text-amber-700 dark:text-amber-400">
                      {brief.stats.unclear}U
                    </span>
                    <span className="text-rose-700 dark:text-rose-400">
                      {brief.stats.missing}M
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenBrief(brief)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(brief.id);
                        setDraftTitle(brief.title);
                      }}
                      aria-label={`Rename ${brief.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-[#1E2B44]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportPdf(brief)}
                      aria-label={`Export ${brief.title} as PDF`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-200/70 dark:hover:bg-[#1E2B44]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteBrief(brief.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded text-xs text-slate-500 hover:bg-slate-200/70 dark:hover:bg-[#1E2B44]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(brief.id)}
                        aria-label={`Delete ${brief.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
