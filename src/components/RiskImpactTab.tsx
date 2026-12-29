import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  HelpCircle,
  MessageSquarePlus,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import type { BriefRecord } from '../types/brief';
import {
  CURRENCY_CONFIG,
  computeBriefRisk,
  formatMoney,
  type CurrencyCode,
} from '../lib/risk';

interface RiskImpactTabProps {
  brief: BriefRecord;
  onJumpToRequirement: (reqId: string) => void;
  onOpenQuestions: () => void;
  onOpenReplyComposer: () => void;
}

export function RiskImpactTab({
  brief,
  onJumpToRequirement,
  onOpenQuestions,
  onOpenReplyComposer,
}: RiskImpactTabProps) {
  const [hourlyRate, setHourlyRate] = useState(65);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');

  const report = useMemo(() => computeBriefRisk(brief, hourlyRate), [brief, hourlyRate]);

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - report.readinessScore / 100);

  const ringStroke =
    report.statusTone === 'emerald'
      ? '#10b981'
      : report.statusTone === 'amber'
        ? '#f59e0b'
        : '#f43f5e';

  const statusBadgeClass =
    report.statusTone === 'emerald'
      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      : report.statusTone === 'amber'
        ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/30'
        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30';

  const totalReqs = brief.requirements.length;
  const downgraded = brief.stats.downgradedCount;

  return (
    <div className="space-y-6">
      {/* Top Row: Readiness Gauge + Financial Risk Exposure + Quote Integrity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Readiness Score Ring */}
        <div className="lg:col-span-4 p-6 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex items-center gap-5">
          <div className="relative h-32 w-32 shrink-0">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 128 128">
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                strokeWidth="10"
                className="stroke-slate-200 dark:stroke-white/[0.08]"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                stroke={ringStroke}
                strokeDasharray={circumference}
                strokeDashoffset={strokeOffset}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {report.readinessScore}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                / 100
              </span>
            </div>
          </div>

          <div className="space-y-2 min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Kickoff Readiness
            </p>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${statusBadgeClass}`}
            >
              {report.statusTone === 'emerald' ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {report.statusLabel}
            </span>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Calculated from quote verification, confirmed scope, checklist progress, and open conflicts.
            </p>
          </div>
        </div>

        {/* Scope-Creep Financial Exposure Calculator */}
        <div className="lg:col-span-5 p-6 rounded-2xl bg-gradient-to-br from-[#071528] via-[#0E1E36] to-[#0A2524] border border-sky-500/25 text-white flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-sky-300 inline-flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5" />
                Unpriced Rework Exposure
              </p>
              <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
                {formatMoney(report.estimatedCost.min, currency)} –{' '}
                {formatMoney(report.estimatedCost.max, currency)}
              </p>
              <p className="mt-1 text-xs text-slate-300 inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-amber-300" />
                {report.estimatedHours.min}–{report.estimatedHours.max} hrs of ambiguous or missing scope
              </p>
            </div>

            <div className="inline-flex rounded-lg bg-white/10 p-0.5 border border-white/15 shrink-0">
              {(['USD', 'INR'] as CurrencyCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`px-2 py-1 rounded text-[10px] font-mono font-semibold transition-colors ${
                    currency === code
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {CURRENCY_CONFIG[code].label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="inline-flex items-center gap-1">
                <DollarSign className="h-3.5 w-3.5 text-emerald-300" />
                Team Hourly Rate
              </span>
              <span className="font-mono font-semibold text-white">
                {formatMoney(hourlyRate, currency)}/hr
              </span>
            </div>
            <input
              type="range"
              min={25}
              max={200}
              step={5}
              value={hourlyRate}
              onChange={(e) => setHourlyRate(Number(e.target.value))}
              aria-label="Hourly team rate for rework cost estimate"
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>
        </div>

        {/* Quote Integrity Breakdown */}
        <div className="lg:col-span-3 p-6 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Score Breakdown
          </p>

          <div className="space-y-3 text-xs">
            {[
              { label: 'Verbatim Quotes', value: report.quoteIntegrityPct, bar: 'bg-emerald-500' },
              { label: 'Confirmed Scope', value: report.confirmedRatioPct, bar: 'bg-sky-500' },
              { label: 'Checklist Done', value: report.checklistPct, bar: 'bg-amber-500' },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400">{row.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {row.value}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${row.bar} transition-all duration-500`}
                    style={{ width: `${row.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <p className="pt-1 border-t border-slate-100 dark:border-white/[0.06] text-[11px] text-slate-500 dark:text-slate-400">
            <strong className="text-slate-800 dark:text-slate-200">{downgraded}</strong> AI claim
            {downgraded === 1 ? '' : 's'} auto-downgraded by Quote Guard across {totalReqs} items.
          </p>
        </div>
      </div>

      {/* Risk Drivers Breakdown List */}
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Exact risk drivers preventing safe kickoff ({report.drivers.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Resolve these items before signing to eliminate surprise rework costs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenQuestions}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.12] transition-colors"
            >
              Review Questions
            </button>
            <button
              type="button"
              onClick={onOpenReplyComposer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Draft Client Reply
            </button>
          </div>
        </div>

        {report.drivers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Zero open risk drivers
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every requirement is backed by a verbatim client quote with zero conflicts.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {report.drivers.map((d) => {
              const badge =
                d.kind === 'CONTRADICTION'
                  ? 'text-rose-700 dark:text-rose-300 bg-rose-500/12 border-rose-500/30'
                  : d.kind === 'MISSING'
                    ? 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25'
                    : 'text-amber-800 dark:text-amber-300 bg-amber-500/12 border-amber-500/30';

              return (
                <div
                  key={d.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${badge}`}
                      >
                        {d.kind === 'CONTRADICTION' ? (
                          <ShieldAlert className="h-3 w-3" />
                        ) : d.kind === 'MISSING' ? (
                          <HelpCircle className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {d.kind}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {d.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{d.reason}</p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right font-mono">
                      <p className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(d.minHours * hourlyRate, currency)}–
                        {formatMoney(d.maxHours * hourlyRate, currency)}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {d.minHours}–{d.maxHours} hrs risk
                      </p>
                    </div>
                    {d.reqId ? (
                      <button
                        type="button"
                        onClick={() => onJumpToRequirement(d.reqId!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-500/10 transition-colors"
                      >
                        Inspect
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenQuestions}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors"
                      >
                        Resolve
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
