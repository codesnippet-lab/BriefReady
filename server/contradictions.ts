import type { ContradictionItem, FollowUpDiffSummary, RequirementItem } from '../src/types/brief.ts';

const WORD_TO_NUM: Record<string, number> = {
  one: 1,
  single: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function parsePageCountToken(token: string): number | null {
  const lower = token.toLowerCase();
  if (lower in WORD_TO_NUM) return WORD_TO_NUM[lower];
  const n = Number(lower);
  return Number.isFinite(n) && n >= 1 && n <= 100 ? n : null;
}

function parseMoneyValue(raw: string): number | null {
  const cleaned = raw.replace(/[, ]/g, '').toLowerCase();
  const mult = cleaned.endsWith('k') ? 1000 : 1;
  const num = Number(cleaned.replace(/[^0-9.]/g, ''));
  return Number.isFinite(num) && num > 0 ? num * mult : null;
}

/**
 * Deterministically detects verbatim conflicting statements across an original
 * client message and any follow-up replies.
 */
export function detectContradictions(fullText: string): ContradictionItem[] {
  const contradictions: ContradictionItem[] = [];
  const text = fullText || '';

  // 1. Page count contradictions ("five pages" vs "one page" / "3 pages")
  const pageMatches: Array<{ quote: string; count: number }> = [];
  const pageRegex = /\b(single|one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s+pages?\b/gi;
  let m: RegExpExecArray | null;
  while ((m = pageRegex.exec(text)) !== null) {
    const count = parsePageCountToken(m[1]);
    if (count !== null && !pageMatches.some((p) => p.count === count)) {
      pageMatches.push({ quote: m[0], count });
    }
  }
  if (pageMatches.length >= 2) {
    const first = pageMatches[0];
    const last = pageMatches[pageMatches.length - 1];
    contradictions.push({
      id: `contra-pages-${first.count}-${last.count}`,
      topic: 'Scope & Pages',
      severity: 'HIGH',
      summary: `Conflicting page count: ${first.count} page(s) vs ${last.count} page(s).`,
      quoteA: first.quote,
      quoteB: last.quote,
      resolutionQuestion: `Should the final website include ${first.count} page(s) or ${last.count} page(s)?`,
    });
  }

  // 2. Budget figure contradictions ("$500" vs "$2,000" or "₹20,000" vs "₹50,000")
  const moneyMatches: Array<{ quote: string; value: number }> = [];
  const moneyRegex = /((?:₹|rs\.?|inr|\$|usd|eur|€|gbp|£)\s?\d[\d,]*(?:\.\d+)?k?|\d[\d,]*\s?(?:k)?\s?(?:usd|inr|rupees|dollars))/gi;
  while ((m = moneyRegex.exec(text)) !== null) {
    const val = parseMoneyValue(m[0]);
    if (val !== null && !moneyMatches.some((x) => Math.abs(x.value - val) < 1)) {
      moneyMatches.push({ quote: m[0].trim(), value: val });
    }
  }
  if (moneyMatches.length >= 2) {
    const a = moneyMatches[0];
    const b = moneyMatches[moneyMatches.length - 1];
    contradictions.push({
      id: `contra-budget-${a.value}-${b.value}`,
      topic: 'Budget & Pricing',
      severity: 'HIGH',
      summary: `Conflicting budget figures mentioned (${a.quote} vs ${b.quote}).`,
      quoteA: a.quote,
      quoteB: b.quote,
      resolutionQuestion: `Please confirm the approved project budget: ${a.quote} or ${b.quote}?`,
    });
  }

  // 3. Color scheme contradictions ("blue colour scheme" vs "red/green/orange/purple theme")
  const colors = ['blue', 'red', 'green', 'yellow', 'orange', 'purple', 'pink', 'black'];
  const foundColors: Array<{ color: string; quote: string }> = [];
  for (const c of colors) {
    const re = new RegExp(`\\b${c}\\s+(?:colou?r(?:\\s+scheme)?|theme|palette|brand(?:ing)?)\\b`, 'i');
    const hit = text.match(re);
    if (hit) foundColors.push({ color: c, quote: hit[0] });
  }
  if (foundColors.length >= 2) {
    contradictions.push({
      id: `contra-color-${foundColors[0].color}-${foundColors[1].color}`,
      topic: 'Design & Style',
      severity: 'MEDIUM',
      summary: `Conflicting colour directions: ${foundColors[0].color} vs ${foundColors[1].color}.`,
      quoteA: foundColors[0].quote,
      quoteB: foundColors[1].quote,
      resolutionQuestion: `Which primary colour direction should we follow: ${foundColors[0].color} or ${foundColors[1].color}?`,
    });
  }

  // 4. Explicit feature removal reversals (e.g., "contact page" vs "no contact page")
  const features = ['contact page', 'contact form', 'menu', 'blog', 'booking', 'gallery', 'about page', 'whatsapp'];
  for (const feat of features) {
    const negRe = new RegExp(`\\b(?:no|remove|without|skip|drop)\\s+(?:a\\s+|the\\s+)?${feat}\\b`, 'i');
    const posRe = new RegExp(`(?<!\\bno\\s)(?<!\\bwithout\\s)(?<!\\bremove\\s)(?<!\\bskip\\s)(?<!\\bdrop\\s)\\b${feat}\\b`, 'i');
    const negHit = text.match(negRe);
    if (negHit) {
      const stripped = text.replace(negRe, ' ');
      const posHit = stripped.match(posRe);
      if (posHit) {
        contradictions.push({
          id: `contra-feature-${feat.replace(/\s+/g, '-')}`,
          topic: 'Scope & Pages',
          severity: 'HIGH',
          summary: `Conflicting instruction on “${feat}”: requested and also excluded.`,
          quoteA: posHit[0],
          quoteB: negHit[0],
          resolutionQuestion: `Should “${feat}” be included in the final scope or removed?`,
        });
      }
    }
  }

  // 5. Urgency / timeline contradictions ("ASAP" / "urgent" vs "no rush" / "next year")
  const urgentHit = text.match(/\b(asap|urgent|urgently|immediately|this week|tomorrow)\b/i);
  const relaxedHit = text.match(/\b(no rush|no hurry|whenever|next year|flexible deadline)\b/i);
  if (urgentHit && relaxedHit) {
    contradictions.push({
      id: 'contra-timeline-urgency',
      topic: 'Timeline & Deadline',
      severity: 'MEDIUM',
      summary: 'Conflicting deadline urgency stated across the message thread.',
      quoteA: urgentHit[0],
      quoteB: relaxedHit[0],
      resolutionQuestion: 'What exact target calendar date should we commit to for launch?',
    });
  }

  return contradictions;
}

/**
 * Computes a concise human-readable diff between requirement snapshots before
 * and after analyzing a client follow-up reply.
 */
export function computeFollowUpDiff(
  before: RequirementItem[],
  after: RequirementItem[],
  contradictionsCount: number
): FollowUpDiffSummary {
  const beforeMap = new Map(before.map((r) => [r.title.toLowerCase(), r]));
  const newlyConfirmed: string[] = [];
  const resolvedFromOpen: string[] = [];
  const newlyAdded: string[] = [];

  for (const item of after) {
    const prev = beforeMap.get(item.title.toLowerCase());
    if (!prev) {
      newlyAdded.push(item.title);
      if (item.status === 'CONFIRMED') newlyConfirmed.push(item.title);
    } else if (prev.status !== 'CONFIRMED' && item.status === 'CONFIRMED') {
      newlyConfirmed.push(item.title);
      resolvedFromOpen.push(item.title);
    }
  }

  const stillOpenCount = after.filter((r) => r.status !== 'CONFIRMED').length;

  return {
    newlyConfirmed,
    resolvedFromOpen,
    newlyAdded,
    stillOpenCount,
    contradictionsFound: contradictionsCount,
  };
}
