import { useEffect, useState } from 'react';
import { Check, Copy, Mail, MessageSquare, Send, X } from 'lucide-react';
import type { BriefRecord } from '../types/brief';
import {
  formatChannelReplyDraft,
  type ReplyChannel,
  type ReplyTone,
} from '../lib/risk';

interface ClientReplyModalProps {
  open: boolean;
  brief: BriefRecord;
  onClose: () => void;
  onCopySuccess: (msg: string) => void;
  onOpenFollowUpSimulator: () => void;
}

export function ClientReplyModal({
  open,
  brief,
  onClose,
  onCopySuccess,
  onOpenFollowUpSimulator,
}: ClientReplyModalProps) {
  const [channel, setChannel] = useState<ReplyChannel>('whatsapp');
  const [tone, setTone] = useState<ReplyTone>('friendly');
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(formatChannelReplyDraft(brief, channel, tone));
      setCopied(false);
    }
  }, [open, brief, channel, tone]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      onCopySuccess(`${channel === 'whatsapp' ? 'WhatsApp' : channel === 'email' ? 'Email' : 'Slack'} reply copied.`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onCopySuccess('Copy failed — select text manually.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Client Follow-Up Reply Composer"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Client Follow-Up Composer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auto-built from verified items, conflicts, and open questions for {brief.clientName}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Channel Selector */}
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#131C30]">
              {(
                [
                  { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
                  { id: 'email', label: 'Email', icon: Mail },
                  { id: 'slack', label: 'Slack', icon: Send },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setChannel(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    channel === id
                      ? 'bg-white dark:bg-[#223250] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* Tone Selector */}
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#131C30]">
              {(
                [
                  { id: 'friendly', label: 'Friendly' },
                  { id: 'professional', label: 'Formal' },
                  { id: 'concise', label: 'Short' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTone(t.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    tone === t.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={12}
            aria-label="Editable client reply draft"
            className="w-full rounded-xl p-4 bg-slate-50 dark:bg-[#070C18] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono leading-relaxed text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/50 resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFollowUpSimulator();
              }}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              Simulate client replying in Follow-Up tab →
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied!' : 'Copy Message'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
