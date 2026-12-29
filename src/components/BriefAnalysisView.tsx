import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Plus,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Brief3DExplorer } from './Brief3DExplorer';
import { ClientReplyModal } from './ClientReplyModal';
import { ErrorBoundary } from './ErrorBoundary';
import { RiskImpactTab } from './RiskImpactTab';
import { computeBriefRisk, formatMoney } from '../lib/risk';
import type {
  BriefRecord,
  ChecklistItem,
  ClarificationQuestion,
  ContradictionItem,
  FollowUpDiffSummary,
  QuestionPriority,
  RequirementCategory,
  RequirementItem,
  RequirementStatus,
} from '../types/brief';
import {
  downloadTextFile,
  formatBriefAsMarkdown,
  formatBriefAsPlainText,
  formatDate,
  formatQuestionsAsPlainText,
  getStatusHighlightClass,
  getStatusLabel,
  getStatusTextClass,
} from '../lib/format';

export type AnalysisTab = 'evidence' | 'map3d' | 'risk' | 'brief' | 'checklist' | 'questions' | 'followup';

const CATEGORIES: RequirementCategory[] = [
  'Scope & Pages',
  'Functionality',
  'Design & Style',
  'Timeline & Deadline',
  'Content & Media',
  'Budget & Pricing',
  'Integrations',
  'Acceptance & Launch',
  'General',
];

interface BriefAnalysisViewProps {
  brief: BriefRecord;
  theme: 'dark' | 'light';
  isDirty: boolean;
  saving: boolean;
  exportingPdf: boolean;
  onChangeBrief: (next: BriefRecord) => void;
  onSave: () => void;
  onExportPdf: () => void;
  onDelete: () => void;
  onSubmitFollowUp: (
    message: string
  ) => Promise<{ diff: FollowUpDiffSummary; contradictions: ContradictionItem[] } | null>;
  onNotify: (msg: string) => void;
  requestedTab?: { tab: AnalysisTab; key: number } | null;
}

interface MessageSegment {
  text: string;
  requirement?: RequirementItem;
}

function buildHighlightedSegments(message: string, requirements: RequirementItem[]): MessageSegment[] {
  type Range = { start: number; end: number; req: RequirementItem };
  const ranges: Range[] = [];

  for (const req of requirements) {
    if (req.status === 'MISSING' || !req.sourceQuote) continue;
    let start = req.sourceStartIndex;
    let end = req.sourceEndIndex;

    if (typeof start !== 'number' || typeof end !== 'number' || start < 0 || end <= start) {
      const idx = message.toLowerCase().indexOf(req.sourceQuote.toLowerCase());
      if (idx === -1) continue;
      start = idx;
      end = idx + req.sourceQuote.length;
    }

    if (start >= 0 && end <= message.length && end > start) {
      ranges.push({ start, end, req });
    }
  }

  // Sort by earliest start, preferring shorter more specific spans on ties
  ranges.sort((a, b) => a.start - b.start || (a.end - a.start) - (b.end - b.start));

  const nonOverlapping: Range[] = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start >= cursor) {
      nonOverlapping.push(r);
      cursor = r.end;
    }
  }

  const segments: MessageSegment[] = [];
  let pos = 0;
  for (const r of nonOverlapping) {
    if (r.start > pos) {
      segments.push({ text: message.slice(pos, r.start) });
    }
    segments.push({ text: message.slice(r.start, r.end), requirement: r.req });
    pos = r.end;
  }
  if (pos < message.length) {
    segments.push({ text: message.slice(pos) });
  }
  return segments;
}

function StatusIcon({ status, className = 'h-3.5 w-3.5' }: { status: RequirementStatus; className?: string }) {
  if (status === 'CONFIRMED') return <CheckCircle2 className={className} />;
  if (status === 'UNCLEAR') return <AlertTriangle className={className} />;
  return <HelpCircle className={className} />;
}

export function BriefAnalysisView({
  brief,
  theme,
  isDirty,
  saving,
  exportingPdf,
  onChangeBrief,
  onSave,
  onExportPdf,
  onDelete,
  onSubmitFollowUp,
  onNotify,
  requestedTab,
}: BriefAnalysisViewProps) {
  const [activeTab, setActiveTab] = useState<AnalysisTab>('evidence');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RequirementStatus>('ALL');
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [editingReqId, setEditingReqId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [replyComposerOpen, setReplyComposerOpen] = useState(false);

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const riskPreview = useMemo(() => computeBriefRisk(brief, 65), [brief]);

  // Checklist inputs
  const [newTaskLabel, setNewTaskLabel] = useState('');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  // Questions view options
  const [groupQuestionsByTopic, setGroupQuestionsByTopic] = useState(false);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionPriority, setNewQuestionPriority] = useState<QuestionPriority>('HIGH');

  // Follow-up reply & diff state
  const [followUpText, setFollowUpText] = useState('');
  const [submittingFollowUp, setSubmittingFollowUp] = useState(false);
  const [lastDiff, setLastDiff] = useState<FollowUpDiffSummary | null>(null);

  const contradictions = brief.contradictions ?? [];
  const followUpReplies = brief.followUpReplies ?? [];

  const fileSlug =
    brief.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'briefready-project';

  const handleAnalyzeFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = followUpText.trim();
    if (text.length < 5) {
      onNotify('Enter at least 5 characters for the client follow-up reply.');
      return;
    }
    setSubmittingFollowUp(true);
    try {
      const res = await onSubmitFollowUp(text);
      if (res) {
        setLastDiff(res.diff);
        setFollowUpText('');
      }
    } finally {
      setSubmittingFollowUp(false);
    }
  };

  const addConflictQuestion = (c: ContradictionItem) => {
    const exists = brief.questions.some(
      (q) => q.question.toLowerCase() === c.resolutionQuestion.toLowerCase()
    );
    if (exists) {
      onNotify('That resolution question is already in your Questions list.');
      return;
    }
    onChangeBrief({
      ...brief,
      questions: [
        {
          id: `q-conflict-${Date.now()}`,
          topic: c.topic,
          priority: 'HIGH',
          question: c.resolutionQuestion,
          reason: `Conflict detected: "${c.quoteA}" vs "${c.quoteB}"`,
        },
        ...brief.questions,
      ],
    });
    onNotify('Resolution question added to Questions tab.');
  };

  const segments = useMemo(
    () => buildHighlightedSegments(brief.originalMessage, brief.requirements),
    [brief.originalMessage, brief.requirements]
  );

  const filteredRequirements = useMemo(() => {
    if (statusFilter === 'ALL') return brief.requirements;
    return brief.requirements.filter((r) => r.status === statusFilter);
  }, [brief.requirements, statusFilter]);

  const checklistPct =
    brief.checklist.length > 0
      ? Math.round((brief.checklist.filter((c) => c.completed).length / brief.checklist.length) * 100)
      : 0;

  const groupedQuestions = useMemo(() => {
    const map = new Map<string, ClarificationQuestion[]>();
    for (const q of brief.questions) {
      const list = map.get(q.topic) ?? [];
      list.push(q);
      map.set(q.topic, list);
    }
    return Array.from(map.entries());
  }, [brief.questions]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied to clipboard.`);
    } catch {
      onNotify('Clipboard access blocked in this browser context.');
    }
  };

  const updateRequirement = (id: string, patch: Partial<RequirementItem>) => {
    const nextReqs = brief.requirements.map((r) => (r.id === id ? { ...r, ...patch } : r));
    onChangeBrief({
      ...brief,
      requirements: nextReqs,
      stats: {
        ...brief.stats,
        total: nextReqs.length,
        confirmed: nextReqs.filter((r) => r.status === 'CONFIRMED').length,
        unclear: nextReqs.filter((r) => r.status === 'UNCLEAR').length,
        missing: nextReqs.filter((r) => r.status === 'MISSING').length,
      },
    });
  };

  const removeRequirement = (id: string) => {
    const nextReqs = brief.requirements.filter((r) => r.id !== id);
    onChangeBrief({
      ...brief,
      requirements: nextReqs,
      stats: {
        ...brief.stats,
        total: nextReqs.length,
        confirmed: nextReqs.filter((r) => r.status === 'CONFIRMED').length,
        unclear: nextReqs.filter((r) => r.status === 'UNCLEAR').length,
        missing: nextReqs.filter((r) => r.status === 'MISSING').length,
      },
    });
    if (selectedReqId === id) setSelectedReqId(null);
  };

  const addCustomRequirement = () => {
    const id = `req-${Date.now()}`;
    const newReq: RequirementItem = {
      id,
      title: 'New requirement',
      description: 'Describe what needs to be built or confirmed.',
      category: 'General',
      status: 'UNCLEAR',
      sourceQuote: '',
      quoteVerified: false,
      verificationNote: 'Manually added by user — attach an exact client quote to mark as Confirmed.',
      clarificationQuestion: 'Please confirm this requirement in writing.',
      vagueTerms: [],
    };
    const nextReqs = [newReq, ...brief.requirements];
    onChangeBrief({
      ...brief,
      requirements: nextReqs,
      stats: {
        ...brief.stats,
        total: nextReqs.length,
        unclear: nextReqs.filter((r) => r.status === 'UNCLEAR').length,
      },
    });
    setStatusFilter('ALL');
    setEditingReqId(id);
    setSelectedReqId(id);
  };

  const updateChecklist = (nextList: ChecklistItem[]) => {
    onChangeBrief({
      ...brief,
      checklist: nextList,
      stats: {
        ...brief.stats,
        checklistTotal: nextList.length,
        checklistCompleted: nextList.filter((i) => i.completed).length,
      },
    });
  };

  const handleAddChecklistTask = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newTaskLabel.trim();
    if (!label) return;
    updateChecklist([
      ...brief.checklist,
      {
        id: `task-${Date.now()}`,
        label,
        category: 'General',
        completed: false,
        source: 'custom',
      },
    ]);
    setNewTaskLabel('');
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newQuestionText.trim();
    if (!text) return;
    const nextQuestions: ClarificationQuestion[] = [
      {
        id: `q-${Date.now()}`,
        topic: 'General',
        priority: newQuestionPriority,
        question: text,
        reason: 'Added manually',
      },
      ...brief.questions,
    ];
    onChangeBrief({ ...brief, questions: nextQuestions });
    setNewQuestionText('');
  };

  const handleJumpToQuote = (req: RequirementItem) => {
    setSelectedReqId(req.id);
    const el = document.getElementById(`quote-${req.id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const confirmedCount = brief.requirements.filter((r) => r.status === 'CONFIRMED').length;
  const unclearCount = brief.requirements.filter((r) => r.status === 'UNCLEAR').length;
  const missingCount = brief.requirements.filter((r) => r.status === 'MISSING').length;

  return (
    <div className="space-y-6">
      {/* Header & Action Bar */}
      <div className="pb-5 border-b border-slate-200 dark:border-[#1E2A42] space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {editingTitle ? (
              <div className="flex items-center gap-2 max-w-xl">
                <input
                  type="text"
                  value={brief.title}
                  autoFocus
                  onChange={(e) => onChangeBrief({ ...brief, title: e.target.value })}
                  onBlur={() => setEditingTitle(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setEditingTitle(false);
                  }}
                  className="w-full px-3 py-1.5 rounded-lg text-xl font-bold bg-white dark:bg-[#11192B] border border-blue-500 text-slate-900 dark:text-slate-50 focus:outline-none"
                />
              </div>
            ) : (
              <div className="flex items-center gap-2 group">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
                  {brief.title}
                </h1>
                <button
                  type="button"
                  onClick={() => setEditingTitle(true)}
                  aria-label="Rename project"
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#162036]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{brief.clientName}</span>
              <span aria-hidden="true">·</span>
              <span>Updated {formatDate(brief.updatedAt)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {brief.analysisSource === 'gemini_ai'
                  ? `Extracted with Gemini AI (${brief.analysisModel})`
                  : `Deterministic Fallback (${brief.analysisModel})`}
              </span>
              {isDirty && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700 dark:text-amber-400">Unsaved edits</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setActiveTab('risk')}
                className={`font-mono font-semibold hover:underline ${
                  riskPreview.statusTone === 'emerald'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : riskPreview.statusTone === 'amber'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                Readiness {riskPreview.readinessScore}/100
                {riskPreview.estimatedHours.mid > 0
                  ? ` · ${formatMoney(riskPreview.estimatedCost.mid, 'USD')} rework risk`
                  : ''}
              </button>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                isDirty
                  ? 'bg-blue-600 hover:bg-blue-700 text-white dark:bg-blue-500 dark:hover:bg-blue-600'
                  : 'bg-white dark:bg-[#11192B] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#24324B] hover:bg-slate-50 dark:hover:bg-[#182238]'
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : isDirty ? 'Save Changes' : 'Saved'}
            </button>

            <button
              type="button"
              onClick={() => setReplyComposerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Client Reply
            </button>

            <button
              type="button"
              onClick={() => copyText(formatBriefAsPlainText(brief), 'Project brief')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#11192B] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#24324B] hover:bg-slate-50 dark:hover:bg-[#182238] transition-colors whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>

            <button
              type="button"
              onClick={() => {
                downloadTextFile(`${fileSlug}.md`, formatBriefAsMarkdown(brief), 'text/markdown;charset=utf-8');
                onNotify('Markdown brief downloaded.');
              }}
              aria-label="Export Markdown"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#11192B] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#24324B] hover:bg-slate-50 dark:hover:bg-[#182238] transition-colors whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              .md
            </button>

            <button
              type="button"
              onClick={() => {
                downloadTextFile(`${fileSlug}.json`, JSON.stringify(brief, null, 2), 'application/json;charset=utf-8');
                onNotify('JSON brief exported.');
              }}
              aria-label="Export JSON"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#11192B] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#24324B] hover:bg-slate-50 dark:hover:bg-[#182238] transition-colors whitespace-nowrap"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              .json
            </button>

            <button
              type="button"
              onClick={onExportPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 text-white disabled:opacity-60 transition-all whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {exportingPdf ? 'Exporting...' : 'PDF'}
            </button>

            {confirmDelete ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onDelete}
                  className="px-3 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 whitespace-nowrap"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#182238]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete brief"
                className="p-2 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Prompt-injection defense or honest fallback notice */}
        {(brief.securityNotice?.promptInjectionDetected || brief.analysisSource === 'deterministic_fallback') && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            {brief.analysisSource === 'deterministic_fallback' && (
              <p className="inline-flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>{brief.analysisNotice}</span>
              </p>
            )}
            {brief.securityNotice?.promptInjectionDetected && (
              <p className="inline-flex items-start gap-2 text-rose-700 dark:text-rose-300 font-medium">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{brief.securityNotice.note}</span>
              </p>
            )}
          </div>
        )}

        {/* Live Contradiction Detection Alert Banner */}
        {contradictions.length > 0 && (
          <div className="p-4 rounded-xl bg-rose-50/90 dark:bg-rose-950/35 border border-rose-300/80 dark:border-rose-500/40 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-800 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {contradictions.length} contradiction{contradictions.length > 1 ? 's' : ''} detected in client message thread
              </span>
            </div>
            <div className="space-y-2">
              {contradictions.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white/80 dark:bg-[#0D1424]/80 rounded-lg px-3 py-2 border border-rose-200/70 dark:border-rose-500/20"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-slate-900 dark:text-slate-100">{c.summary}</p>
                    <p className="font-mono text-[11px] text-rose-700 dark:text-rose-300">
                      “{c.quoteA}” <span className="text-slate-400">vs</span> “{c.quoteB}”
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addConflictQuestion(c)}
                    className="px-2.5 py-1 rounded text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-500 whitespace-nowrap w-fit shrink-0"
                  >
                    + Add Question
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Workspace Sub-Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#121B2E] w-full sm:w-fit overflow-x-auto">
          {(
            [
              { id: 'evidence', label: `Evidence (${brief.requirements.length})` },
              { id: 'map3d', label: '3D Map' },
              { id: 'risk', label: 'Impact & Risk' },
              { id: 'brief', label: 'Project Brief' },
              {
                id: 'checklist',
                label: `Checklist (${brief.checklist.filter((c) => c.completed).length}/${brief.checklist.length})`,
              },
              { id: 'questions', label: `Questions (${brief.questions.length})` },
              {
                id: 'followup',
                label: `Follow-Up${followUpReplies.length > 0 ? ` (${followUpReplies.length})` : ''}`,
              },
            ] as Array<{ id: AnalysisTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-[#1E2C47] text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.id === 'map3d' && <Box className="h-3 w-3 text-sky-500" />}
              {tab.id === 'risk' && <TrendingUp className="h-3 w-3 text-emerald-500" />}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Live Quote Verification Coverage Line */}
        {(() => {
          const nonMissing = brief.requirements.filter((r) => r.status !== 'MISSING');
          const quoteBacked = nonMissing.filter((r) => r.quoteVerified).length;
          const pct = nonMissing.length > 0 ? Math.round((quoteBacked / nonMissing.length) * 100) : 0;
          return (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex items-center gap-3 flex-1 max-w-md">
                <div className="h-1.5 flex-1 rounded-full bg-slate-200 dark:bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-blue-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {quoteBacked}/{nonMissing.length} quotes verified ({pct}%)
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Proof over polish · unverified Confirmed items downgrade automatically on save
              </span>
            </div>
          );
        })()}
      </div>

      {/* TAB 1: Side-by-Side Evidence & Requirements Workspace */}
      {activeTab === 'evidence' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT PANEL: Verbatim Original Message */}
          <section className="lg:col-span-5 lg:sticky lg:top-20 rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E2A42] flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Original Client Message
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Verbatim · read-only
              </span>
            </div>

            <div className="p-5 max-h-[540px] overflow-y-auto panel-scroll">
              <p className="text-sm leading-7 whitespace-pre-wrap text-slate-800 dark:text-slate-200 font-normal">
                {segments.map((seg, idx) => {
                  if (!seg.requirement) {
                    return <span key={idx}>{seg.text}</span>;
                  }
                  const isSelected = selectedReqId === seg.requirement.id;
                  return (
                    <mark
                      key={idx}
                      id={`quote-${seg.requirement.id}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedReqId(seg.requirement!.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedReqId(seg.requirement!.id);
                        }
                      }}
                      title={`${getStatusLabel(seg.requirement.status)}: ${seg.requirement.title}`}
                      className={`rounded px-1 py-0.5 cursor-pointer transition-colors ${getStatusHighlightClass(
                        seg.requirement.status,
                        isSelected
                      )}`}
                    >
                      {seg.text}
                    </mark>
                  );
                })}
              </p>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-[#1E2A42] text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>Click any highlighted phrase to jump to its requirement.</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                Confirmed ({confirmedCount})
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                Unclear ({unclearCount})
              </span>
              <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                Missing ({missingCount})
              </span>
            </div>
          </section>

          {/* RIGHT PANEL: Requirement Cards */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#121B2E]">
                {(
                  [
                    { id: 'ALL', label: `All ${brief.requirements.length}` },
                    { id: 'CONFIRMED', label: `Confirmed ${confirmedCount}` },
                    { id: 'UNCLEAR', label: `Unclear ${unclearCount}` },
                    { id: 'MISSING', label: `Missing ${missingCount}` },
                  ] as Array<{ id: 'ALL' | RequirementStatus; label: string }>
                ).map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setStatusFilter(filter.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                      statusFilter === filter.id
                        ? 'bg-white dark:bg-[#1E2C47] text-slate-900 dark:text-slate-50 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {(unclearCount > 0 || missingCount > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      const unresolved = brief.requirements.filter((r) => r.status !== 'CONFIRMED');
                      if (unresolved.length === 0) return;
                      const currentIdx = unresolved.findIndex((r) => r.id === selectedReqId);
                      const next = unresolved[(currentIdx + 1) % unresolved.length];
                      setStatusFilter('ALL');
                      handleJumpToQuote(next);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 hover:bg-amber-50 dark:hover:bg-amber-950/35 transition-colors whitespace-nowrap"
                  >
                    Next unresolved
                  </button>
                )}

                <button
                  type="button"
                  onClick={addCustomRequirement}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Requirement
                </button>
              </div>
            </div>

            {filteredRequirements.length === 0 ? (
              <div className="p-10 rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] text-center text-sm text-slate-500 dark:text-slate-400">
                No requirements match this filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRequirements.map((req) => {
                  const isSelected = selectedReqId === req.id;
                  const isEditing = editingReqId === req.id;

                  return (
                    <article
                      key={req.id}
                      onClick={() => handleJumpToQuote(req)}
                      className={`p-5 rounded-xl bg-white dark:bg-[#11192B] border transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-blue-500 dark:border-blue-400 ring-1 ring-blue-500/30'
                          : 'border-slate-200 dark:border-[#1E2A42] hover:border-slate-300 dark:hover:border-[#2C3E5E]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${getStatusTextClass(req.status)}`}
                            >
                              <StatusIcon status={req.status} />
                              {getStatusLabel(req.status)}
                            </span>
                            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                            <span className="text-slate-500 dark:text-slate-400">{req.category}</span>
                            {req.originalStatusBeforeVerification === 'CONFIRMED' && req.status === 'UNCLEAR' && (
                              <>
                                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                                <span className="text-amber-700 dark:text-amber-400 font-medium">
                                  Downgraded by quote check
                                </span>
                              </>
                            )}
                          </div>

                          {isEditing ? (
                            <div
                              className="mt-3 space-y-3"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={req.title}
                                  onChange={(e) => updateRequirement(req.id, { title: e.target.value })}
                                  className="px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-50 dark:bg-[#0D1424] border border-slate-300 dark:border-[#2B3B59] text-slate-900 dark:text-slate-100"
                                />
                                <select
                                  value={req.category}
                                  onChange={(e) =>
                                    updateRequirement(req.id, { category: e.target.value as RequirementCategory })
                                  }
                                  className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0D1424] border border-slate-300 dark:border-[#2B3B59] text-slate-900 dark:text-slate-100"
                                >
                                  {CATEGORIES.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <textarea
                                rows={2}
                                value={req.description}
                                onChange={(e) => updateRequirement(req.id, { description: e.target.value })}
                                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0D1424] border border-slate-300 dark:border-[#2B3B59] text-slate-900 dark:text-slate-100"
                              />

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <select
                                  value={req.status}
                                  onChange={(e) =>
                                    updateRequirement(req.id, { status: e.target.value as RequirementStatus })
                                  }
                                  className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0D1424] border border-slate-300 dark:border-[#2B3B59] text-slate-900 dark:text-slate-100"
                                >
                                  <option value="CONFIRMED">Confirmed (requires exact quote)</option>
                                  <option value="UNCLEAR">Unclear</option>
                                  <option value="MISSING">Missing</option>
                                </select>
                                <input
                                  type="text"
                                  value={req.sourceQuote}
                                  placeholder="Exact quote from client message"
                                  onChange={(e) => updateRequirement(req.id, { sourceQuote: e.target.value })}
                                  className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-[#0D1424] border border-slate-300 dark:border-[#2B3B59] text-slate-900 dark:text-slate-100"
                                />
                              </div>

                              {req.status !== 'CONFIRMED' && (
                                <input
                                  type="text"
                                  value={req.clarificationQuestion}
                                  placeholder="Clarification question for client"
                                  onChange={(e) =>
                                    updateRequirement(req.id, { clarificationQuestion: e.target.value })
                                  }
                                  className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-[#0D1424] border border-slate-300 dark:border-[#2B3B59] text-slate-900 dark:text-slate-100"
                                />
                              )}

                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => removeRequirement(req.id)}
                                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                >
                                  Remove
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingReqId(null)}
                                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700"
                                >
                                  Done
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {req.title}
                              </h3>
                              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                {req.description}
                              </p>

                              {req.sourceQuote ? (
                                <p className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1B263C] text-xs font-mono text-slate-600 dark:text-slate-400">
                                  Source quote: “{req.sourceQuote}”
                                </p>
                              ) : (
                                <p className="mt-3 pt-3 border-t border-slate-100 dark:border-[#1B263C] text-xs text-rose-700 dark:text-rose-400">
                                  To be confirmed — no supporting quote found in the original message.
                                </p>
                              )}

                              {req.status !== 'CONFIRMED' && req.clarificationQuestion && (
                                <p className="mt-2 text-xs text-blue-700 dark:text-blue-300">
                                  Ask client: {req.clarificationQuestion}
                                </p>
                              )}
                            </>
                          )}
                        </div>

                        {!isEditing && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingReqId(req.id);
                            }}
                            aria-label={`Edit ${req.title}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#19243B] shrink-0"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Editable 11-Section Project Brief */}
      {activeTab === 'brief' && (
        <div className="max-w-4xl space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                Structured Project Brief
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Unsupported items remain explicitly marked as “To be confirmed”. Edit any summary field before copying or exporting PDF.
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText(formatBriefAsPlainText(brief), 'Formatted brief')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Brief
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#1E2A42] rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42]">
            <div className="p-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                1. Project overview
              </h3>
              <textarea
                rows={3}
                value={brief.briefSections.projectOverview}
                onChange={(e) =>
                  onChangeBrief({
                    ...brief,
                    briefSections: { ...brief.briefSections, projectOverview: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0D1424] border border-slate-200 dark:border-[#24324B] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </div>

            <div className="p-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                2. Project objectives
              </h3>
              <textarea
                rows={2}
                value={brief.briefSections.projectObjectives}
                onChange={(e) =>
                  onChangeBrief({
                    ...brief,
                    briefSections: { ...brief.briefSections, projectObjectives: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0D1424] border border-slate-200 dark:border-[#24324B] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </div>

            <div className="p-6 space-y-2">
              <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                3. Confirmed requirements
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {brief.requirements.filter((r) => r.status === 'CONFIRMED').length === 0 ? (
                  <li className="text-slate-500">To be confirmed</li>
                ) : (
                  brief.requirements
                    .filter((r) => r.status === 'CONFIRMED')
                    .map((r) => (
                      <li key={r.id}>
                        <span className="font-medium text-slate-900 dark:text-slate-100">{r.title}:</span>{' '}
                        {r.description}{' '}
                        <span className="font-mono text-xs text-slate-500">(“{r.sourceQuote}”)</span>
                      </li>
                    ))
                )}
              </ul>
            </div>

            <div className="p-6 space-y-2">
              <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                4. Unclear requirements
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {brief.requirements.filter((r) => r.status === 'UNCLEAR').length === 0 ? (
                  <li className="text-slate-500">None currently flagged.</li>
                ) : (
                  brief.requirements
                    .filter((r) => r.status === 'UNCLEAR')
                    .map((r) => (
                      <li key={r.id}>
                        <span className="font-medium text-slate-900 dark:text-slate-100">{r.title}:</span>{' '}
                        {r.description}
                      </li>
                    ))
                )}
              </ul>
            </div>

            <div className="p-6 space-y-2">
              <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                5. Missing information
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {brief.requirements.filter((r) => r.status === 'MISSING').length === 0 ? (
                  <li className="text-slate-500">None currently flagged.</li>
                ) : (
                  brief.requirements
                    .filter((r) => r.status === 'MISSING')
                    .map((r) => (
                      <li key={r.id}>
                        <span className="font-medium text-slate-900 dark:text-slate-100">{r.title}:</span>{' '}
                        To be confirmed
                      </li>
                    ))
                )}
              </ul>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  6. Functional requirements
                </h3>
                <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                  {brief.briefSections.functionalRequirements.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  7. Design requirements
                </h3>
                <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                  {brief.briefSections.designRequirements.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  8. Deadline information
                </h3>
                <input
                  type="text"
                  value={brief.briefSections.deadlineInformation}
                  onChange={(e) =>
                    onChangeBrief({
                      ...brief,
                      briefSections: { ...brief.briefSections, deadlineInformation: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0D1424] border border-slate-200 dark:border-[#24324B] text-slate-800 dark:text-slate-200"
                />
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  9. Content responsibilities
                </h3>
                <input
                  type="text"
                  value={brief.briefSections.contentResponsibilities}
                  onChange={(e) =>
                    onChangeBrief({
                      ...brief,
                      briefSections: { ...brief.briefSections, contentResponsibilities: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0D1424] border border-slate-200 dark:border-[#24324B] text-slate-800 dark:text-slate-200"
                />
              </div>
            </div>

            <div className="p-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                10. Deliverables
              </h3>
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {brief.checklist.map((item) => (
                  <li key={item.id}>
                    {item.label}{' '}
                    <span className="text-xs text-slate-500">
                      ({item.completed ? 'Completed' : 'Pending'})
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-6 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                11. Acceptance criteria
              </h3>
              <textarea
                rows={2}
                value={brief.briefSections.acceptanceCriteria}
                onChange={(e) =>
                  onChangeBrief({
                    ...brief,
                    briefSections: { ...brief.briefSections, acceptanceCriteria: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0D1424] border border-slate-200 dark:border-[#24324B] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Interactive Deliverables Checklist */}
      {activeTab === 'checklist' && (
        <div className="max-w-3xl space-y-5">
          <div className="p-5 rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Deliverables Progress
              </h2>
              <span className="font-mono text-sm font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                {checklistPct}%
              </span>
            </div>
            <div className="mt-3 h-2 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-[#1B253A]">
              <div
                className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-200"
                style={{ width: `${checklistPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {brief.checklist.filter((c) => c.completed).length} of {brief.checklist.length} tasks completed. Remember to save changes to persist to SQLite.
            </p>
          </div>

          <form onSubmit={handleAddChecklistTask} className="flex gap-2">
            <input
              type="text"
              value={newTaskLabel}
              onChange={(e) => setNewTaskLabel(e.target.value)}
              placeholder="Add a deliverable or milestone task..."
              className="flex-1 px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#24324B] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Task
            </button>
          </form>

          <div className="rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] divide-y divide-slate-100 dark:divide-[#1A253B]">
            {brief.checklist.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No tasks in this checklist yet.
              </div>
            ) : (
              brief.checklist.map((task) => {
                const isEditing = editingTaskId === task.id;
                return (
                  <div
                    key={task.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-[#152038] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={task.completed}
                        onClick={() =>
                          updateChecklist(
                            brief.checklist.map((c) =>
                              c.id === task.id ? { ...c, completed: !c.completed } : c
                            )
                          )
                        }
                        className={`h-5 w-5 rounded flex items-center justify-center border shrink-0 transition-colors ${
                          task.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 hover:border-blue-500'
                        }`}
                      >
                        {task.completed && <Check className="h-3.5 w-3.5" />}
                      </button>

                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          value={task.label}
                          onChange={(e) =>
                            updateChecklist(
                              brief.checklist.map((c) =>
                                c.id === task.id ? { ...c, label: e.target.value } : c
                              )
                            )
                          }
                          onBlur={() => setEditingTaskId(null)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') setEditingTaskId(null);
                          }}
                          className="flex-1 px-2.5 py-1 rounded text-sm bg-slate-50 dark:bg-[#0D1424] border border-blue-500 text-slate-900 dark:text-slate-100"
                        />
                      ) : (
                        <span
                          className={`text-sm truncate ${
                            task.completed
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {task.label}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline text-xs text-slate-400 dark:text-slate-500">
                        {task.category}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(task.id)}
                        aria-label={`Edit ${task.label}`}
                        className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateChecklist(brief.checklist.filter((c) => c.id !== task.id))}
                        aria-label={`Remove ${task.label}`}
                        className="p-1.5 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Prioritised Client Clarification Questions */}
      {activeTab === 'questions' && (
        <div className="max-w-4xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                Prioritised Client Questions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Practical, non-technical questions sorted by scope risk. Copy individually or all at once.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGroupQuestionsByTopic((prev) => !prev)}
                className="px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#24324B] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#182238] whitespace-nowrap"
              >
                {groupQuestionsByTopic ? 'Sort by Priority' : 'Group by Topic'}
              </button>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    formatQuestionsAsPlainText(brief.title, brief.questions),
                    'All client questions'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy All
              </button>
            </div>
          </div>

          <form onSubmit={handleAddQuestion} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newQuestionText}
              onChange={(e) => setNewQuestionText(e.target.value)}
              placeholder="Add another question for the client..."
              className="flex-1 px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#24324B] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <select
              value={newQuestionPriority}
              onChange={(e) => setNewQuestionPriority(e.target.value as QuestionPriority)}
              className="px-3 py-2.5 rounded-lg text-xs font-medium bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#24324B] text-slate-800 dark:text-slate-200"
            >
              <option value="HIGH">High priority</option>
              <option value="MEDIUM">Medium priority</option>
              <option value="LOW">Low priority</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </form>

          {groupQuestionsByTopic ? (
            <div className="space-y-5">
              {groupedQuestions.map(([topic, items]) => (
                <div key={topic} className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {topic} ({items.length})
                  </h3>
                  <div className="rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] divide-y divide-slate-100 dark:divide-[#1A253B]">
                    {items.map((q) => (
                      <QuestionRow
                        key={q.id}
                        question={q}
                        onCopy={() => copyText(q.question, 'Question')}
                        onChange={(text) =>
                          onChangeBrief({
                            ...brief,
                            questions: brief.questions.map((item) =>
                              item.id === q.id ? { ...item, question: text } : item
                            ),
                          })
                        }
                        onDelete={() =>
                          onChangeBrief({
                            ...brief,
                            questions: brief.questions.filter((item) => item.id !== q.id),
                          })
                        }
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] divide-y divide-slate-100 dark:divide-[#1A253B]">
              {brief.questions.map((q) => (
                <QuestionRow
                  key={q.id}
                  question={q}
                  onCopy={() => copyText(q.question, 'Question')}
                  onChange={(text) =>
                    onChangeBrief({
                      ...brief,
                      questions: brief.questions.map((item) =>
                        item.id === q.id ? { ...item, question: text } : item
                      ),
                    })
                  }
                  onDelete={() =>
                    onChangeBrief({
                      ...brief,
                      questions: brief.questions.filter((item) => item.id !== q.id),
                    })
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CLIENT FOLLOW-UP REPLY & SCOPE DIFF */}
      {activeTab === 'followup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Message Thread */}
          <div className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Client message thread
              </h2>
              <span className="text-xs font-mono text-slate-500">
                {1 + followUpReplies.length} message{followUpReplies.length > 0 ? 's' : ''}
              </span>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0D1424] border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                    Original · {brief.clientName}
                  </span>
                  <span>{formatDate(brief.createdAt)}</span>
                </div>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {brief.originalMessage}
                </p>
              </div>

              {followUpReplies.map((reply, idx) => (
                <div
                  key={reply.id}
                  className="p-4 rounded-lg bg-emerald-50/70 dark:bg-emerald-500/[0.08] border border-emerald-200/80 dark:border-emerald-500/25 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                    <span className="font-semibold">
                      Follow-up #{idx + 1} · {reply.sender}
                    </span>
                    <span>{formatDate(reply.createdAt)}</span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {reply.message}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Paste New Client Reply + Live Scope Diff */}
          <div className="lg:col-span-6 space-y-5">
            <form
              onSubmit={handleAnalyzeFollowUp}
              className="p-6 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Paste follow-up reply
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setFollowUpText(
                      'Actually make it only one page instead of five pages, and we have a budget of ₹35,000. Launch date is 20 November.'
                    )
                  }
                  className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline"
                >
                  Load example reply
                </button>
              </div>

              <textarea
                value={followUpText}
                onChange={(e) => setFollowUpText(e.target.value)}
                rows={4}
                placeholder="Paste the client's reply from WhatsApp or email to merge into this brief and check for contradictions..."
                className="w-full p-3.5 rounded-lg text-sm leading-relaxed bg-slate-50 dark:bg-[#0D1424] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-none"
              />

              <button
                type="submit"
                disabled={submittingFollowUp}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 disabled:opacity-60 transition-all"
              >
                {submittingFollowUp ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Re-verifying thread...
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Analyze Follow-Up & Diff
                  </>
                )}
              </button>
            </form>

            {lastDiff && (
              <div className="p-6 rounded-xl bg-white dark:bg-[#111827] border border-emerald-300/80 dark:border-emerald-500/35 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Latest scope diff
                </h3>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25">
                    <p className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                      +{lastDiff.newlyConfirmed.length}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">Newly confirmed</p>
                  </div>
                  <div className="p-3 rounded-lg bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/25">
                    <p className="font-mono text-xl font-bold tabular-nums text-sky-700 dark:text-sky-300">
                      +{lastDiff.newlyAdded.length}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">New items</p>
                  </div>
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25">
                    <p className="font-mono text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300">
                      {lastDiff.contradictionsFound}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">Conflicts</p>
                  </div>
                </div>
                {lastDiff.newlyConfirmed.length > 0 && (
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <strong className="text-emerald-700 dark:text-emerald-400">Confirmed:</strong>{' '}
                    {lastDiff.newlyConfirmed.join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'map3d' && (
        <ErrorBoundary
          resetKey={brief.id}
          title="3D Requirement Map could not render"
          description="Try resetting the 3D view. You can keep reviewing everything in the Evidence and Project Brief tabs."
        >
          <Brief3DExplorer
            brief={brief}
            theme={theme}
            onSelectEvidence={(reqId) => {
              setSelectedReqId(reqId);
              setStatusFilter('ALL');
              setActiveTab('evidence');
            }}
            onUpdateStatus={(reqId, nextStatus) => {
              updateRequirement(reqId, { status: nextStatus });
              onNotify(`Requirement status updated to ${getStatusLabel(nextStatus)}. Save to persist.`);
            }}
          />
        </ErrorBoundary>
      )}

      {activeTab === 'risk' && (
        <RiskImpactTab
          brief={brief}
          onJumpToRequirement={(reqId) => {
            setSelectedReqId(reqId);
            setStatusFilter('ALL');
            setActiveTab('evidence');
          }}
          onOpenQuestions={() => setActiveTab('questions')}
          onOpenReplyComposer={() => setReplyComposerOpen(true)}
        />
      )}

      <ClientReplyModal
        open={replyComposerOpen}
        brief={brief}
        onClose={() => setReplyComposerOpen(false)}
        onCopySuccess={(msg) => onNotify(msg)}
        onOpenFollowUpSimulator={() => setActiveTab('followup')}
      />
    </div>
  );
}

function QuestionRow({
  question,
  onCopy,
  onChange,
  onDelete,
}: {
  question: ClarificationQuestion;
  onCopy: () => void;
  onChange: (text: string) => void;
  onDelete: () => void;
}) {
  const priorityClass =
    question.priority === 'HIGH'
      ? 'text-rose-700 dark:text-rose-400'
      : question.priority === 'MEDIUM'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-slate-500 dark:text-slate-400';

  return (
    <div className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 text-xs">
          <span className={`font-semibold ${priorityClass}`}>
            {question.priority === 'HIGH'
              ? 'High priority'
              : question.priority === 'MEDIUM'
                ? 'Medium priority'
                : 'Low priority'}
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <span className="text-slate-500 dark:text-slate-400">{question.topic}</span>
        </div>
        <input
          type="text"
          value={question.question}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-2.5 py-1.5 -ml-2.5 rounded-md text-sm bg-transparent hover:bg-slate-50 dark:hover:bg-[#162036] focus:bg-slate-50 dark:focus:bg-[#0D1424] focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-900 dark:text-slate-100"
        />
        {question.reason && (
          <p className="text-xs text-slate-500 dark:text-slate-500">{question.reason}</p>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onCopy}
          aria-label="Copy question"
          className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#19243B]"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label="Delete question"
          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
