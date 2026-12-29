import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  FileCheck2,
  FolderKanban,
  HelpCircle,
  LayoutTemplate,
  PlusSquare,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { BriefRecord } from '../types/brief';
import { formatRelativeTime } from '../lib/format';
import { computeBriefRisk, formatMoney } from '../lib/risk';
import { TiltCard3D } from './InteractiveSurface';

interface HomeViewProps {
  briefs: BriefRecord[];
  onStartNew: () => void;
  onOpenBrief: (brief: BriefRecord) => void;
  onViewOverview: () => void;
  onViewAllBriefs: () => void;
  onViewTemplates: () => void;
  onOpenShowcase: () => void;
  onStartJudgeTour: () => void;
}

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Paste any client message',
    description:
      'Drop in raw WhatsApp notes, emails, or Hinglish chat threads untouched. Prompt-injection text is isolated as untrusted data.',
    accent: 'text-sky-600 dark:text-sky-300 border-sky-400/60',
  },
  {
    step: '02',
    title: 'Verify every quote verbatim',
    description:
      'No exact quote from the client, no Confirmed label. Vague terms and missing topics auto-flag as Unclear or Missing.',
    accent: 'text-emerald-600 dark:text-emerald-300 border-emerald-400/60',
  },
  {
    step: '03',
    title: 'Share & export with confidence',
    description:
      'Explore requirements in 3D, merge follow-up replies with diff tracking, copy polite client questions, or download an A4 PDF.',
    accent: 'text-amber-700 dark:text-amber-300 border-amber-400/60',
  },
];

export function HomeView({
  briefs,
  onStartNew,
  onOpenBrief,
  onViewOverview,
  onViewAllBriefs,
  onViewTemplates,
  onOpenShowcase,
  onStartJudgeTour,
}: HomeViewProps) {
  const totals = briefs.reduce(
    (acc, b) => {
      const risk = computeBriefRisk(b, 65);
      return {
        confirmed: acc.confirmed + b.stats.confirmed,
        unclear: acc.unclear + b.stats.unclear,
        missing: acc.missing + b.stats.missing,
        reworkUsd: acc.reworkUsd + risk.estimatedCost.mid,
      };
    },
    { confirmed: 0, unclear: 0, missing: 0, reworkUsd: 0 }
  );
  const allReqs = totals.confirmed + totals.unclear + totals.missing;
  const verifiedPct = allReqs > 0 ? Math.round((totals.confirmed / allReqs) * 100) : 0;
  const recentBriefs = briefs.slice(0, 4);

  return (
    <div className="space-y-8">
      {/* Welcome Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#071528] via-[#0B1F33] to-[#082423] border border-sky-500/25 p-7 sm:p-10 text-white shadow-sm">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-sky-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-4">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-sky-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              BriefReady Home
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.08]">
              Turn raw client chats into{' '}
              <span className="bg-gradient-to-r from-sky-300 via-emerald-300 to-amber-200 bg-clip-text text-transparent">
                verified project briefs.
              </span>
            </h1>
            <p className="text-sm sm:text-base text-slate-200/85 leading-relaxed max-w-xl">
              Start a new requirement analysis, pick up where you left off in your saved library, or explore the interactive 3D verification pipeline.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartNew}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-[#040711] bg-gradient-to-r from-sky-300 to-emerald-300 hover:from-sky-200 hover:to-emerald-200 transition-all"
              >
                <PlusSquare className="h-4 w-4" />
                Analyze Client Message
              </button>
              <button
                type="button"
                onClick={onStartJudgeTour}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-sky-500/20 border border-sky-400/45 hover:bg-sky-500/30 transition-colors"
              >
                <Compass className="h-4 w-4 text-sky-300" />
                60s Judge Tour
              </button>
              <button
                type="button"
                onClick={onOpenShowcase}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white border border-white/25 hover:bg-white/10 transition-colors"
              >
                <Sparkles className="h-4 w-4 text-sky-300" />
                3D Showcase
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Live Summary Numbers */}
          <div className="grid grid-cols-2 gap-3 sm:min-w-[280px] shrink-0">
            <div className="rounded-xl bg-white/[0.06] border border-white/[0.1] p-4">
              <p className="font-mono text-2xl font-bold tabular-nums text-white">{briefs.length}</p>
              <p className="mt-0.5 text-xs text-slate-300">Saved Briefs</p>
            </div>
            <div className="rounded-xl bg-white/[0.06] border border-white/[0.1] p-4">
              <p className="font-mono text-2xl font-bold tabular-nums text-emerald-300">
                {verifiedPct}%
              </p>
              <p className="mt-0.5 text-xs text-slate-300">Verified Ratio</p>
            </div>
            <div className="rounded-xl bg-white/[0.06] border border-white/[0.1] p-4">
              <p className="font-mono text-2xl font-bold tabular-nums text-amber-300">
                {formatMoney(totals.reworkUsd, 'USD')}
              </p>
              <p className="mt-0.5 text-xs text-slate-300">Rework Risk Caught</p>
            </div>
            <div className="rounded-xl bg-white/[0.06] border border-white/[0.1] p-4">
              <p className="font-mono text-2xl font-bold tabular-nums text-rose-300">
                {totals.unclear + totals.missing}
              </p>
              <p className="mt-0.5 text-xs text-slate-300">Open Gaps Flagged</p>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Action Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Quick actions</h2>
          <button
            type="button"
            onClick={onViewOverview}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
          >
            Go to analytics overview
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <TiltCard3D className="rounded-xl">
            <button
              type="button"
              onClick={onStartNew}
              className="group w-full h-full text-left p-5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 transition-colors"
            >
              <div className="h-9 w-9 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-300 flex items-center justify-center">
                <PlusSquare className="h-4 w-4" />
              </div>
              <h3 className="mt-3.5 text-sm font-semibold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                New Analysis
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Extract, verify quotes verbatim, and flag vague wording in seconds.
              </p>
            </button>
          </TiltCard3D>

          <TiltCard3D className="rounded-xl">
            <button
              type="button"
              onClick={onViewAllBriefs}
              className="group w-full h-full text-left p-5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 transition-colors"
            >
              <div className="h-9 w-9 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
                <FolderKanban className="h-4 w-4" />
              </div>
              <h3 className="mt-3.5 text-sm font-semibold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-300 transition-colors">
                All Briefs ({briefs.length})
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Search, edit, view 3D maps, or export saved briefs as PDF, MD, or JSON.
              </p>
            </button>
          </TiltCard3D>

          <TiltCard3D className="rounded-xl">
            <button
              type="button"
              onClick={onViewTemplates}
              className="group w-full h-full text-left p-5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-amber-500/50 transition-colors"
            >
              <div className="h-9 w-9 rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                <LayoutTemplate className="h-4 w-4" />
              </div>
              <h3 className="mt-3.5 text-sm font-semibold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-300 transition-colors">
                Starter Templates
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Test bakery, Hinglish salon, and prompt-injection sample messages.
              </p>
            </button>
          </TiltCard3D>

          <TiltCard3D className="rounded-xl">
            <button
              type="button"
              onClick={onOpenShowcase}
              className="group w-full h-full text-left p-5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 transition-colors"
            >
              <div className="h-9 w-9 rounded-lg bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                <Sparkles className="h-4 w-4" />
              </div>
              <h3 className="mt-3.5 text-sm font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
                3D Verification Stage
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Jump to the interactive 3D showcase, live quote guard, and demo.
              </p>
            </button>
          </TiltCard3D>
        </div>
      </section>

      {/* Two-column: Recent Briefs + How It Works */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 p-6 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Jump back into a brief
            </h2>
            {briefs.length > 0 && (
              <button
                type="button"
                onClick={onViewAllBriefs}
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
              >
                View all
              </button>
            )}
          </div>

          {recentBriefs.length === 0 ? (
            <div className="py-10 text-center border-t border-slate-100 dark:border-white/[0.06]">
              <FileCheck2 className="h-7 w-7 text-slate-400 mx-auto" />
              <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                No briefs saved yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Analyze a client message or try a starter template to populate your library.
              </p>
              <button
                type="button"
                onClick={onStartNew}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 transition-colors"
              >
                Create your first brief
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {recentBriefs.map((brief) => (
                <button
                  key={brief.id}
                  type="button"
                  onClick={() => onOpenBrief(brief)}
                  className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {brief.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {brief.clientName} · Updated {formatRelativeTime(brief.updatedAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {brief.stats.confirmed}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {brief.stats.unclear}
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                      <HelpCircle className="h-3.5 w-3.5" />
                      {brief.stats.missing}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-5 p-6 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            How BriefReady verifies scope
          </h2>

          <div className="space-y-4">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className={`pl-4 border-l-2 ${item.accent}`}>
                <p className="font-mono text-[11px] font-semibold">Step {item.step}</p>
                <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
