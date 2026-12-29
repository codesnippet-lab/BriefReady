import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';

export interface TourStep {
  title: string;
  caption: string;
  tag: string;
}

export const JUDGE_TOUR_STEPS: TourStep[] = [
  {
    tag: '01 · Verbatim Evidence',
    title: 'Every Confirmed item is locked to an exact quote',
    caption:
      'Click any requirement card to jump to its exact highlighted sentence in the raw message. Fabricated AI claims are automatically downgraded.',
  },
  {
    tag: '02 · 3D Constellation',
    title: 'Explore scope health spatially in 3D',
    caption:
      'Orbit, toggle X-Ray, slide Layers apart, and click any node to inspect its verbatim quote or update its status live.',
  },
  {
    tag: '03 · Impact & Risk',
    title: 'Quantify surprise rework cost before kickoff',
    caption:
      'Adjust the team hourly rate or switch USD/INR to see the exact unpriced hours and risk drivers behind every Missing or Unclear item.',
  },
  {
    tag: '04 · Follow-Up Loop',
    title: 'Draft replies & merge client answers with diff tracking',
    caption:
      'Click Client Reply for WhatsApp/Email/Slack drafts, then paste a client reply here to watch resolved items and new conflicts update live.',
  },
];

interface JudgeTourBarProps {
  step: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function JudgeTourBar({ step, onPrev, onNext, onClose }: JudgeTourBarProps) {
  const current = JUDGE_TOUR_STEPS[step];
  if (!current) return null;
  const isFirst = step === 0;
  const isLast = step === JUDGE_TOUR_STEPS.length - 1;

  return (
    <div
      role="region"
      aria-label="Interactive Judge Tour"
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,640px)] rounded-2xl bg-[#071122]/96 text-white border border-sky-400/40 shadow-2xl px-4 py-3.5 backdrop-blur-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <Compass className="h-3.5 w-3.5 text-sky-300 shrink-0" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              Judge Tour · {current.tag}
            </span>
          </div>
          <p className="text-sm font-semibold leading-snug text-white">{current.title}</p>
          <p className="text-xs text-slate-300 leading-relaxed">{current.caption}</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close judge tour"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {JUDGE_TOUR_STEPS.map((s, idx) => (
            <span
              key={s.tag}
              className={`h-1.5 rounded-full transition-all ${
                idx === step ? 'w-6 bg-emerald-400' : idx < step ? 'w-2 bg-sky-400/70' : 'w-2 bg-white/20'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={isFirst}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <button
            type="button"
            onClick={isLast ? onClose : onNext}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-sky-400 to-emerald-400 text-slate-950 hover:from-sky-300 hover:to-emerald-300 transition-all"
          >
            {isLast ? 'Finish Tour' : 'Next Step'}
            {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
