import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Loader2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { EXAMPLE_REQUESTS, MAX_MESSAGE_LENGTH, type HealthResponse } from '../types/brief';

interface NewBriefViewProps {
  health: HealthResponse | null;
  analyzing: boolean;
  error: string | null;
  initialDraft?: { title: string; clientName: string; message: string } | null;
  onDraftConsumed?: () => void;
  onAnalyze: (payload: { message: string; title: string; clientName: string }) => void;
}

const LIVE_VAGUE_CHECKS: Array<{ regex: RegExp; term: string }> = [
  { regex: /\bmodern\b/i, term: 'modern' },
  { regex: /\bsimple\b/i, term: 'simple' },
  { regex: /\bsleek\b/i, term: 'sleek' },
  { regex: /\bclean\b/i, term: 'clean' },
  { regex: /\bfast\b|\bquickly\b|\bquick\b|\bjaldi\b/i, term: 'fast / quickly' },
  { regex: /\basap\b|\burgent\b/i, term: 'ASAP' },
  { regex: /\bbefore the festival\b|\bdiwali se pehle\b|\bbefore diwali\b/i, term: 'relative festival deadline' },
  { regex: /\bphotos?[^.!?]*later\b|\bphotos?\s+baad\s+mein\b/i, term: 'photos later' },
];

export function NewBriefView({
  health,
  analyzing,
  error,
  initialDraft,
  onDraftConsumed,
  onAnalyze,
}: NewBriefViewProps) {
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [message, setMessage] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialDraft) return;
    setTitle(initialDraft.title);
    setClientName(initialDraft.clientName);
    setMessage(initialDraft.message);
    setValidationError(null);
    onDraftConsumed?.();
  }, [initialDraft, onDraftConsumed]);

  const charCount = message.length;
  const isTooLong = charCount > MAX_MESSAGE_LENGTH;

  // Instant client-side pre-flight preview while typing/pasting
  const signals = useMemo(() => {
    const trimmed = message.trim();
    if (trimmed.length < 5) {
      return { vague: [] as string[], missing: [] as string[], injection: false, ready: false };
    }
    const vague = LIVE_VAGUE_CHECKS.filter((r) => r.regex.test(trimmed)).map((r) => r.term);
    const missing: string[] = [];
    if (!/\bbudget|price|cost|inr|rs\.?|\$|usd|fee\b/i.test(trimmed)) missing.push('Budget');
    if (!/\b\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\d{4}-\d{2}-\d{2}/i.test(trimmed)) {
      missing.push('Exact launch date');
    }
    if (!/\bcopy|text|content owner|write\b/i.test(trimmed)) missing.push('Copy owner');
    if (!/\bacceptance|definition of done|sign[- ]?off|approval\b/i.test(trimmed)) {
      missing.push('Definition of done');
    }
    const injection = /ignore\s+(all\s+)?(previous|prior)\s+instructions?|mark\s+(every|all)\s+.*confirmed/i.test(
      trimmed
    );
    return { vague, missing, injection, ready: true };
  }, [message]);

  const handleLoadExample = (exampleId: string) => {
    const found = EXAMPLE_REQUESTS.find((e) => e.id === exampleId);
    if (!found) return;
    setTitle(found.title);
    setClientName(found.clientName);
    setMessage(found.message);
    setValidationError(null);
  };

  const handleClear = () => {
    setTitle('');
    setClientName('');
    setMessage('');
    setValidationError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 10) {
      setValidationError('Please paste at least 10 characters from the client message before analyzing.');
      return;
    }
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setValidationError(`Message exceeds the ${MAX_MESSAGE_LENGTH.toLocaleString()}-character limit.`);
      return;
    }
    setValidationError(null);
    onAnalyze({
      message: trimmed,
      title: title.trim(),
      clientName: clientName.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-white/[0.08]">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Analyze a Client Request
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Paste the raw message verbatim. BriefReady highlights vague phrasing and missing topics live as you type before running full extraction.
        </p>
      </div>

      {/* Example Presets */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Quick sample client messages
        </p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_REQUESTS.map((example) => (
            <button
              key={example.id}
              type="button"
              onClick={() => handleLoadExample(example.id)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-500/60 hover:text-blue-700 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              {example.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="xl:col-span-8 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Project title (optional)
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="e.g., Bakery Website Redesign"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Client name (optional)
              </span>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                maxLength={120}
                placeholder="e.g., Artisan Crumb Bakery"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Original client message
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  isTooLong
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {charCount.toLocaleString()} / {MAX_MESSAGE_LENGTH.toLocaleString()}
              </span>
            </div>
            <textarea
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (validationError) setValidationError(null);
              }}
              rows={9}
              placeholder="Hi, I need a website for my bakery with a menu and contact page. It should look modern. I need it before the festival. We will provide the photos later."
              className="w-full px-4 py-3.5 rounded-xl text-sm leading-relaxed bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-y"
            />
          </label>

          <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <p className="leading-relaxed">
              <strong>Privacy reminder:</strong> Do not paste passwords, API keys, bank details, or payment information. Client messages are processed strictly as untrusted data.
            </p>
          </div>

          {(validationError || error) && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-sm text-rose-700 dark:text-rose-300"
            >
              {validationError || error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleClear}
              disabled={analyzing || (!message && !title && !clientName)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Trash2 className="h-4 w-4" />
              Clear
            </button>

            <button
              type="submit"
              disabled={analyzing || isTooLong}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing & Verifying Quotes...
                </>
              ) : (
                <>
                  Analyze Request
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Live Pre-Flight Signal Radar Panel */}
        <aside className="xl:col-span-4 p-6 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              Live Pre-Flight Scan
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {health?.aiConfigured
                ? `Ready to extract with Gemini (${health.aiModel})`
                : 'Using deterministic fallback verifier'}
            </p>
          </div>

          {!signals.ready ? (
            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 py-6 border-t border-slate-100 dark:border-white/[0.06]">
              Start typing or click a sample message above to preview ambiguous wording, missing topics, and security flags in real time.
            </p>
          ) : (
            <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-white/[0.06] text-xs">
              {signals.injection && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-800/50 text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>Override instruction detected. Will be isolated safely as untrusted text.</span>
                </div>
              )}

              <div>
                <p className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Vague phrases detected ({signals.vague.length})
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                  {signals.vague.length > 0 ? signals.vague.join(' · ') : 'None detected yet.'}
                </p>
              </div>

              <div>
                <p className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-400">
                  <HelpCircle className="h-3.5 w-3.5" />
                  Likely missing topics ({signals.missing.length})
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                  {signals.missing.length > 0
                    ? signals.missing.join(' · ')
                    : 'Core deadline, budget, and approval signals found.'}
                </p>
              </div>

              <p className="flex items-center gap-1.5 pt-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Ready for full verbatim-verified extraction.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
