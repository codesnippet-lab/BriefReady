import type { BriefRecord } from '../types/brief';

export type ReplyChannel = 'whatsapp' | 'email' | 'slack';
export type ReplyTone = 'friendly' | 'professional' | 'concise';
export type CurrencyCode = 'USD' | 'INR';

export interface RiskDriver {
  id: string;
  title: string;
  kind: 'UNCLEAR' | 'MISSING' | 'CONTRADICTION';
  category: string;
  reason: string;
  minHours: number;
  maxHours: number;
  reqId?: string;
}

export interface BriefRiskReport {
  readinessScore: number;
  statusLabel: 'Ready to Kick Off' | 'Confirm Gaps First' | 'High Dispute Risk';
  statusTone: 'emerald' | 'amber' | 'rose';
  quoteIntegrityPct: number;
  confirmedRatioPct: number;
  checklistPct: number;
  contradictionPenalty: number;
  estimatedHours: { min: number; max: number; mid: number };
  estimatedCost: { min: number; max: number; mid: number };
  drivers: RiskDriver[];
}

export const CURRENCY_CONFIG: Record<CurrencyCode, { symbol: string; rateMultiplier: number; label: string }> = {
  USD: { symbol: '$', rateMultiplier: 1, label: 'USD' },
  INR: { symbol: '₹', rateMultiplier: 84, label: 'INR' },
};

export function formatMoney(amountUsd: number, currency: CurrencyCode): string {
  const cfg = CURRENCY_CONFIG[currency];
  const converted = Math.round(amountUsd * cfg.rateMultiplier);
  return `${cfg.symbol}${converted.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US')}`;
}

export function computeBriefRisk(brief: BriefRecord, hourlyRateUsd = 65): BriefRiskReport {
  const reqs = brief.requirements ?? [];
  const checklist = brief.checklist ?? [];
  const contradictions = brief.contradictions ?? [];

  const total = reqs.length;
  const confirmed = reqs.filter((r) => r.status === 'CONFIRMED').length;
  const unclearItems = reqs.filter((r) => r.status === 'UNCLEAR');
  const missingItems = reqs.filter((r) => r.status === 'MISSING');
  const nonMissing = reqs.filter((r) => r.status !== 'MISSING');
  const quoteVerifiedCount = nonMissing.filter((r) => r.quoteVerified).length;

  const confirmedRatioPct = total > 0 ? Math.round((confirmed / total) * 100) : 0;
  const quoteIntegrityPct =
    nonMissing.length > 0 ? Math.round((quoteVerifiedCount / nonMissing.length) * 100) : confirmed > 0 ? 100 : 0;
  const checklistPct =
    checklist.length > 0
      ? Math.round((checklist.filter((c) => c.completed).length / checklist.length) * 100)
      : 0;

  const contradictionPenalty = Math.min(28, contradictions.length * 14);
  const missingPenalty = Math.min(24, missingItems.length * 5);

  const rawScore =
    confirmedRatioPct * 0.52 +
    quoteIntegrityPct * 0.33 +
    checklistPct * 0.15 -
    contradictionPenalty * 0.65 -
    missingPenalty * 0.35;

  const readinessScore = Math.max(8, Math.min(100, Math.round(total === 0 ? 0 : rawScore)));

  const statusLabel: BriefRiskReport['statusLabel'] =
    readinessScore >= 78 && contradictions.length === 0
      ? 'Ready to Kick Off'
      : readinessScore >= 48
        ? 'Confirm Gaps First'
        : 'High Dispute Risk';

  const statusTone: BriefRiskReport['statusTone'] =
    statusLabel === 'Ready to Kick Off'
      ? 'emerald'
      : statusLabel === 'Confirm Gaps First'
        ? 'amber'
        : 'rose';

  const drivers: RiskDriver[] = [];

  for (const c of contradictions) {
    drivers.push({
      id: `con-${c.id}`,
      title: `Conflict: ${c.topic}`,
      kind: 'CONTRADICTION',
      category: c.topic,
      reason: c.summary,
      minHours: c.severity === 'HIGH' ? 8 : 5,
      maxHours: c.severity === 'HIGH' ? 14 : 9,
    });
  }

  for (const r of missingItems) {
    drivers.push({
      id: `miss-${r.id}`,
      title: r.title,
      kind: 'MISSING',
      category: r.category,
      reason: 'Missing from client message — unpriced surprise scope risk.',
      minHours: 4,
      maxHours: 8,
      reqId: r.id,
    });
  }

  for (const r of unclearItems) {
    const extra = r.vagueTerms?.length > 0 ? 1 : 0;
    drivers.push({
      id: `unc-${r.id}`,
      title: r.title,
      kind: 'UNCLEAR',
      category: r.category,
      reason:
        r.vagueTerms?.length > 0
          ? `Vague phrasing detected (${r.vagueTerms.slice(0, 3).join(', ')}).`
          : r.verificationNote || 'Needs explicit client confirmation.',
      minHours: 2 + extra,
      maxHours: 5 + extra,
      reqId: r.id,
    });
  }

  const minHours = drivers.reduce((sum, d) => sum + d.minHours, 0);
  const maxHours = drivers.reduce((sum, d) => sum + d.maxHours, 0);
  const midHours = Math.round((minHours + maxHours) / 2);

  return {
    readinessScore,
    statusLabel,
    statusTone,
    quoteIntegrityPct,
    confirmedRatioPct,
    checklistPct,
    contradictionPenalty,
    estimatedHours: { min: minHours, max: maxHours, mid: midHours },
    estimatedCost: {
      min: Math.round(minHours * hourlyRateUsd),
      max: Math.round(maxHours * hourlyRateUsd),
      mid: Math.round(midHours * hourlyRateUsd),
    },
    drivers,
  };
}

export function formatChannelReplyDraft(
  brief: BriefRecord,
  channel: ReplyChannel,
  tone: ReplyTone
): string {
  const confirmed = (brief.requirements ?? []).filter((r) => r.status === 'CONFIRMED');
  const openQuestions = (brief.questions ?? []).slice(0, tone === 'concise' ? 4 : 7);
  const contradictions = brief.contradictions ?? [];
  const client = brief.clientName || 'there';

  const bold = (txt: string) => (channel === 'email' ? txt : `*${txt}*`);

  const lines: string[] = [];

  if (channel === 'email') {
    lines.push(`Subject: Quick confirmation before we start "${brief.title}"`);
    lines.push('');
  }

  if (tone === 'concise') {
    lines.push(`Hi ${client}! Quick check on ${bold(brief.title)} before kickoff:`);
  } else if (tone === 'professional') {
    lines.push(`Dear ${client},`);
    lines.push('');
    lines.push(
      `Thank you for sharing the details for ${bold(brief.title)}. To lock down an accurate quote and delivery schedule, here is a quick summary of what we have confirmed:`
    );
  } else {
    lines.push(`Hi ${client},`);
    lines.push('');
    lines.push(
      `Excited to get started on ${bold(brief.title)}! Just double-checking a few quick details so there are zero surprises later:`
    );
  }

  if (tone !== 'concise') {
    lines.push('');
    lines.push(bold('Confirmed from your message:'));
    if (confirmed.length > 0) {
      confirmed.slice(0, 6).forEach((r) => lines.push(`• ${r.title}`));
    } else {
      lines.push('• Initial project request received — ready to lock scope below.');
    }
  }

  if (contradictions.length > 0) {
    lines.push('');
    lines.push(bold(channel === 'whatsapp' ? 'Quick conflict to clarify:' : 'Contradictions to confirm:'));
    contradictions.forEach((c) => {
      lines.push(`• ${c.resolutionQuestion} ("${c.quoteA}" vs "${c.quoteB}")`);
    });
  }

  if (openQuestions.length > 0) {
    lines.push('');
    lines.push(
      bold(
        tone === 'concise'
          ? 'Could you confirm:'
          : 'Just a few quick questions to finalize the brief:'
      )
    );
    openQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q.question}`);
    });
  }

  lines.push('');
  if (tone === 'concise') {
    lines.push('Reply here and I will send the final locked brief & timeline!');
  } else if (tone === 'professional') {
    lines.push(
      'Once you confirm these items, I will share the finalized project brief, milestone schedule, and sign-off sheet.'
    );
    lines.push('');
    lines.push('Best regards,');
  } else {
    lines.push('Once you reply, I will lock the brief & timeline so we can dive straight in!');
  }

  return lines.join('\n');
}
