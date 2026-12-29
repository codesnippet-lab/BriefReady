import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  HelpCircle,
  Plus,
} from 'lucide-react';
import type { ActivityItem, BriefRecord } from '../types/brief';
import { formatRelativeTime } from '../lib/format';

interface DashboardViewProps {
  briefs: BriefRecord[];
  activity: ActivityItem[];
  loading: boolean;
  onCreateNew: () => void;
  onOpenBrief: (brief: BriefRecord) => void;
  onViewAllSaved: () => void;
  onViewActivity: () => void;
  onNotify: (msg: string) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function ClarityRing({
  confirmed,
  unclear,
  missing,
}: {
  confirmed: number;
  unclear: number;
  missing: number;
}) {
  const total = confirmed + unclear + missing;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;

  const confirmedLen = total > 0 ? (confirmed / total) * circumference : 0;
  const unclearLen = total > 0 ? (unclear / total) * circumference : 0;
  const missingLen = total > 0 ? (missing / total) * circumference : 0;

  const confirmedPct = total > 0 ? Math.round((confirmed / total) * 100) : 0;

  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="12"
          className="stroke-slate-100 dark:stroke-white/[0.06]"
        />
        {confirmedLen > 0 && (
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            strokeWidth="12"
            strokeLinecap="butt"
            stroke="#10B981"
            strokeDasharray={`${confirmedLen} ${circumference}`}
            strokeDashoffset={0}
            className="transition-all duration-500"
          />
        )}
        {unclearLen > 0 && (
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            strokeWidth="12"
            strokeLinecap="butt"
            stroke="#F59E0B"
            strokeDasharray={`${unclearLen} ${circumference}`}
            strokeDashoffset={-confirmedLen}
            className="transition-all duration-500"
          />
        )}
        {missingLen > 0 && (
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            strokeWidth="12"
            strokeLinecap="butt"
            stroke="#F43F5E"
            strokeDasharray={`${missingLen} ${circumference}`}
            strokeDashoffset={-(confirmedLen + unclearLen)}
            className="transition-all duration-500"
          />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
          {confirmedPct}%
        </span>
        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          Verified
        </span>
      </div>
    </div>
  );
}

export function DashboardView({
  briefs,
  activity,
  loading,
  onCreateNew,
  onOpenBrief,
  onViewAllSaved,
  onViewActivity,
  onNotify,
}: DashboardViewProps) {
  const totalBriefs = briefs.length;
  const totalConfirmed = briefs.reduce((sum, b) => sum + b.stats.confirmed, 0);
  const totalUnclear = briefs.reduce((sum, b) => sum + b.stats.unclear, 0);
  const totalMissing = briefs.reduce((sum, b) => sum + b.stats.missing, 0);
  const totalRequirements = totalConfirmed + totalUnclear + totalMissing;
  const totalDowngraded = briefs.reduce((sum, b) => sum + b.stats.downgradedCount, 0);
  const checklistTotal = briefs.reduce((sum, b) => sum + b.stats.checklistTotal, 0);
  const checklistCompleted = briefs.reduce((sum, b) => sum + b.stats.checklistCompleted, 0);
  const checklistPct = checklistTotal > 0 ? Math.round((checklistCompleted / checklistTotal) * 100) : 0;

  const confirmedPct = totalRequirements > 0 ? (totalConfirmed / totalRequirements) * 100 : 0;
  const unclearPct = totalRequirements > 0 ? (totalUnclear / totalRequirements) * 100 : 0;
  const missingPct = totalRequirements > 0 ? (totalMissing / totalRequirements) * 100 : 0;

  const outstandingQuestions = briefs
    .flatMap((b) =>
      b.questions
        .filter((q) => q.priority === 'HIGH')
        .map((q) => ({ ...q, briefId: b.id, briefTitle: b.title, brief: b }))
    )
    .slice(0, 5);

  const handleCopyQuestion = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Question copied to clipboard.');
    } catch {
      onNotify('Clipboard access unavailable in this browser.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-slate-200/70 dark:bg-slate-800/60" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Command Center Heading */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-white/[0.08]">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-[34px] font-bold tracking-[-0.03em] text-slate-950 dark:text-white leading-tight">
            {getGreeting()}. Let’s eliminate the guesswork.
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Your projects, requirements, and outstanding decisions in one place.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 shadow-sm transition-all whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Analysis
        </button>
      </div>

      {/* Interactive Top Statistics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <button
          type="button"
          onClick={onViewAllSaved}
          className="text-left p-5 rounded-xl bg-sky-50/70 dark:bg-sky-500/[0.08] border border-sky-200/80 dark:border-sky-500/25 hover:border-sky-400 dark:hover:border-sky-400/60 transition-colors"
        >
          <p className="text-xs font-medium text-sky-700 dark:text-sky-300">Total Briefs</p>
          <p className="mt-2.5 font-mono text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {totalBriefs}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Open library →</p>
        </button>

        <button
          type="button"
          onClick={() => briefs[0] && onOpenBrief(briefs[0])}
          className="text-left p-5 rounded-xl bg-emerald-50/75 dark:bg-emerald-500/[0.08] border border-emerald-200/85 dark:border-emerald-500/25 hover:border-emerald-400 dark:hover:border-emerald-400/60 transition-colors"
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Confirmed
          </p>
          <p className="mt-2.5 font-mono text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {totalConfirmed}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Verbatim verified</p>
        </button>

        <button
          type="button"
          onClick={() => briefs[0] && onOpenBrief(briefs[0])}
          className="text-left p-5 rounded-xl bg-amber-50/80 dark:bg-amber-500/[0.09] border border-amber-200/85 dark:border-amber-500/25 hover:border-amber-400 dark:hover:border-amber-400/60 transition-colors"
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            Unclear
          </p>
          <p className="mt-2.5 font-mono text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {totalUnclear}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Needs clarification</p>
        </button>

        <button
          type="button"
          onClick={() => briefs[0] && onOpenBrief(briefs[0])}
          className="text-left p-5 rounded-xl bg-rose-50/75 dark:bg-rose-500/[0.08] border border-rose-200/85 dark:border-rose-500/25 hover:border-rose-400 dark:hover:border-rose-400/60 transition-colors"
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            <HelpCircle className="h-3.5 w-3.5" />
            Missing
          </p>
          <p className="mt-2.5 font-mono text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {totalMissing}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">To be confirmed</p>
        </button>

        <button
          type="button"
          onClick={() => briefs[0] && onOpenBrief(briefs[0])}
          className="col-span-2 sm:col-span-1 text-left p-5 rounded-xl bg-indigo-50/75 dark:bg-indigo-500/[0.09] border border-indigo-200/85 dark:border-indigo-500/25 hover:border-indigo-400 dark:hover:border-indigo-400/60 transition-colors"
        >
          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">Checklist Done</p>
          <p className="mt-2.5 font-mono text-3xl font-semibold tabular-nums text-slate-950 dark:text-white">
            {checklistPct}%
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {checklistCompleted}/{checklistTotal} tasks
          </p>
        </button>
      </div>

      {/* Visual Evidence Clarity Ring + Scope Risk Summary */}
      <div className="p-6 sm:p-7 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <ClarityRing
            confirmed={totalConfirmed}
            unclear={totalUnclear}
            missing={totalMissing}
          />
          <div className="space-y-2.5 max-w-md">
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
              Evidence Clarity Overview
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Live ratio across <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">{totalRequirements}</span> extracted requirements from <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">{totalBriefs}</span> saved {totalBriefs === 1 ? 'brief' : 'briefs'}.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums pt-1">
              <span className="text-emerald-700 dark:text-emerald-400">
                {Math.round(confirmedPct)}% confirmed
              </span>
              <span className="text-amber-700 dark:text-amber-400">
                {Math.round(unclearPct)}% unclear
              </span>
              <span className="text-rose-700 dark:text-rose-400">
                {Math.round(missingPct)}% missing
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 lg:pl-8 lg:border-l border-slate-200 dark:border-white/[0.08] shrink-0">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">High-priority Qs</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-950 dark:text-white">
              {outstandingQuestions.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Auto-downgraded</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
              {totalDowngraded}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Tasks remaining</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-blue-700 dark:text-blue-400">
              {Math.max(0, checklistTotal - checklistCompleted)}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split: Recent Briefs + Outstanding Decisions & Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Recent Briefs
            </h2>
            {briefs.length > 0 && (
              <button
                type="button"
                onClick={onViewAllSaved}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                All briefs
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {briefs.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No briefs analyzed yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Start with a raw client message or load a template to extract verified requirements.
              </p>
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Analyze Client Request
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
              {briefs.slice(0, 6).map((brief) => {
                const pct =
                  brief.stats.checklistTotal > 0
                    ? Math.round((brief.stats.checklistCompleted / brief.stats.checklistTotal) * 100)
                    : 0;
                return (
                  <button
                    key={brief.id}
                    type="button"
                    onClick={() => onOpenBrief(brief)}
                    className="w-full px-6 py-4 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {brief.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {brief.clientName}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {brief.analysisSource === 'gemini_ai' ? 'Gemini AI' : 'Fallback'}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {formatRelativeTime(brief.updatedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3.5 shrink-0 font-mono text-xs tabular-nums">
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {brief.stats.confirmed}C
                      </span>
                      <span className="text-amber-700 dark:text-amber-400">
                        {brief.stats.unclear}U
                      </span>
                      <span className="text-rose-700 dark:text-rose-400">
                        {brief.stats.missing}M
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 w-9 text-right">
                        {pct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="xl:col-span-5 space-y-6">
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Outstanding Decisions
              </h2>
            </div>

            {outstandingQuestions.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No high-priority clarification questions pending.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {outstandingQuestions.map((item) => (
                  <div key={item.id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenBrief(item.brief)}
                      className="text-left min-w-0 flex-1 group"
                    >
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 leading-snug">
                        {item.question}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 truncate">
                        {item.briefTitle} · {item.topic}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyQuestion(item.question)}
                      aria-label="Copy client question"
                      className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Recent Activity
              </h2>
              {activity.length > 0 && (
                <button
                  type="button"
                  onClick={onViewActivity}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  Full log
                </button>
              )}
            </div>

            {activity.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Activity appears here as briefs are analyzed and updated.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {activity.slice(0, 4).map((entry) => (
                  <div key={entry.id} className="px-6 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {entry.action}
                      </p>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                        {formatRelativeTime(entry.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {entry.briefTitle}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
