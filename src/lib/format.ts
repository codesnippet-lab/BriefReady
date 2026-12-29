import type { BriefRecord, ClarificationQuestion, RequirementStatus } from '../types/brief';

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getStatusLabel(status: RequirementStatus): string {
  if (status === 'CONFIRMED') return 'Confirmed';
  if (status === 'UNCLEAR') return 'Unclear';
  return 'Missing';
}

export function getStatusTextClass(status: RequirementStatus): string {
  if (status === 'CONFIRMED') return 'text-emerald-700 dark:text-emerald-400';
  if (status === 'UNCLEAR') return 'text-amber-700 dark:text-amber-400';
  return 'text-rose-700 dark:text-rose-400';
}

export function getStatusHighlightClass(status: RequirementStatus, isActive: boolean): string {
  if (status === 'CONFIRMED') {
    return isActive
      ? 'bg-emerald-500/35 text-slate-950 dark:text-white underline decoration-emerald-600 dark:decoration-emerald-400 decoration-2 underline-offset-4'
      : 'bg-emerald-500/15 dark:bg-emerald-500/20 text-slate-900 dark:text-emerald-100 hover:bg-emerald-500/25';
  }
  if (status === 'UNCLEAR') {
    return isActive
      ? 'bg-amber-500/40 text-slate-950 dark:text-white underline decoration-amber-600 dark:decoration-amber-400 decoration-2 underline-offset-4'
      : 'bg-amber-500/15 dark:bg-amber-500/20 text-slate-900 dark:text-amber-100 hover:bg-amber-500/25';
  }
  return isActive
    ? 'bg-rose-500/35 text-slate-950 dark:text-white underline decoration-rose-600 dark:decoration-rose-400 decoration-2 underline-offset-4'
    : 'bg-rose-500/15 dark:bg-rose-500/20 text-slate-900 dark:text-rose-100 hover:bg-rose-500/25';
}

export function formatBriefAsPlainText(brief: BriefRecord): string {
  const lines: string[] = [];
  lines.push(`PROJECT BRIEF: ${brief.title}`);
  lines.push(`Client: ${brief.clientName}`);
  lines.push(`Updated: ${formatDate(brief.updatedAt)}`);
  lines.push(
    `Analysis Mode: ${brief.analysisSource === 'gemini_ai' ? `Google Gemini (${brief.analysisModel})` : 'Deterministic Fallback'}`
  );
  lines.push('');
  lines.push('1. PROJECT OVERVIEW');
  lines.push(brief.briefSections.projectOverview);
  lines.push('');
  lines.push('2. PROJECT OBJECTIVES');
  lines.push(brief.briefSections.projectObjectives);
  lines.push('');
  lines.push('3. CONFIRMED REQUIREMENTS');
  const confirmed = brief.requirements.filter((r) => r.status === 'CONFIRMED');
  if (confirmed.length === 0) {
    lines.push('- To be confirmed');
  } else {
    confirmed.forEach((r) => lines.push(`- ${r.title}: ${r.description} (Quote: "${r.sourceQuote}")`));
  }
  lines.push('');
  lines.push('4. UNCLEAR REQUIREMENTS');
  const unclear = brief.requirements.filter((r) => r.status === 'UNCLEAR');
  if (unclear.length === 0) {
    lines.push('- None');
  } else {
    unclear.forEach((r) =>
      lines.push(`- ${r.title}: ${r.description} | Question: ${r.clarificationQuestion}`)
    );
  }
  lines.push('');
  lines.push('5. MISSING INFORMATION');
  const missing = brief.requirements.filter((r) => r.status === 'MISSING');
  if (missing.length === 0) {
    lines.push('- None');
  } else {
    missing.forEach((r) => lines.push(`- ${r.title}: To be confirmed`));
  }
  lines.push('');
  lines.push('6. FUNCTIONAL REQUIREMENTS');
  brief.briefSections.functionalRequirements.forEach((item) => lines.push(`- ${item}`));
  lines.push('');
  lines.push('7. DESIGN REQUIREMENTS');
  brief.briefSections.designRequirements.forEach((item) => lines.push(`- ${item}`));
  lines.push('');
  lines.push('8. DEADLINE INFORMATION');
  lines.push(brief.briefSections.deadlineInformation || 'To be confirmed');
  lines.push('');
  lines.push('9. CONTENT RESPONSIBILITIES');
  lines.push(brief.briefSections.contentResponsibilities || 'To be confirmed');
  lines.push('');
  lines.push('10. DELIVERABLES CHECKLIST');
  brief.checklist.forEach((c) => lines.push(`- [${c.completed ? 'x' : ' '}] ${c.label}`));
  lines.push('');
  lines.push('11. ACCEPTANCE CRITERIA');
  lines.push(brief.briefSections.acceptanceCriteria || 'To be confirmed');
  return lines.join('\n');
}

export function formatQuestionsAsPlainText(title: string, questions: ClarificationQuestion[]): string {
  const lines = [`Clarification Questions for: ${title}`, ''];
  questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. [${q.priority} · ${q.topic}] ${q.question}`);
  });
  return lines.join('\n');
}

export function formatClientReplyDraft(brief: BriefRecord): string {
  const confirmed = brief.requirements.filter((r) => r.status === 'CONFIRMED');
  const openQuestions = brief.questions.slice(0, 6);
  const contradictions = brief.contradictions ?? [];
  const lines: string[] = [];

  lines.push(`Hi ${brief.clientName},`);
  lines.push('');
  lines.push(`Thanks for sharing details for "${brief.title}". Before we kick off, here is what I have confirmed from your message:`);
  lines.push('');
  if (confirmed.length > 0) {
    confirmed.forEach((r) => lines.push(`• ${r.title}`));
  } else {
    lines.push('• Initial project request received — ready to lock scope below.');
  }

  if (contradictions.length > 0) {
    lines.push('');
    lines.push('Quick contradiction to double-check:');
    contradictions.forEach((c) => {
      lines.push(`• ${c.resolutionQuestion} ("${c.quoteA}" vs "${c.quoteB}")`);
    });
  }

  if (openQuestions.length > 0) {
    lines.push('');
    lines.push('To make sure there are no surprises, could you quickly confirm:');
    openQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q.question}`);
    });
  }

  lines.push('');
  lines.push('Once you confirm these, I will lock the timeline and final brief so we can start right away.');
  return lines.join('\n');
}

export function formatBriefAsMarkdown(brief: BriefRecord): string {
  const lines: string[] = [];
  lines.push(`# ${brief.title}`);
  lines.push(`**Client:** ${brief.clientName}  `);
  lines.push(`**Updated:** ${formatDate(brief.updatedAt)}  `);
  lines.push(`**Summary:** ${brief.stats.confirmed} Confirmed · ${brief.stats.unclear} Unclear · ${brief.stats.missing} Missing`);
  lines.push('');
  lines.push('## Overview');
  lines.push(brief.briefSections.projectOverview);
  lines.push('');
  lines.push('## Requirements');
  brief.requirements.forEach((r) => {
    const badge = r.status === 'CONFIRMED' ? 'CONFIRMED' : r.status === 'UNCLEAR' ? 'UNCLEAR' : 'MISSING';
    lines.push(`- **[${badge}] ${r.title}** (${r.category}) — ${r.description}${r.sourceQuote ? `  \n  > "${r.sourceQuote}"` : ''}`);
  });

  if (brief.contradictions && brief.contradictions.length > 0) {
    lines.push('');
    lines.push('## Detected Contradictions');
    brief.contradictions.forEach((c) => {
      lines.push(`- **${c.topic} (${c.severity}):** ${c.summary} (\`${c.quoteA}\` vs \`${c.quoteB}\`)`);
    });
  }

  lines.push('');
  lines.push('## Deliverables Checklist');
  brief.checklist.forEach((c) => lines.push(`- [${c.completed ? 'x' : ' '}] ${c.label}`));

  lines.push('');
  lines.push('## Open Questions');
  brief.questions.forEach((q, idx) => lines.push(`${idx + 1}. **[${q.priority}]** ${q.question}`));

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
