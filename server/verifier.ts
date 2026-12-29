import { randomUUID } from 'node:crypto';
import type {
  BriefSummaryStats,
  ChecklistItem,
  ClarificationQuestion,
  ProjectBriefSections,
  QuestionPriority,
  RequirementCategory,
  RequirementItem,
  RequirementStatus,
  SecurityNotice,
} from '../src/types/brief.ts';

export const VAGUE_TERMS: Array<{ pattern: RegExp; term: string; question: string }> = [
  {
    pattern: /\bmodern\b/i,
    term: 'modern',
    question: 'Which 2-3 reference websites represent the visual style you mean by "modern"?',
  },
  {
    pattern: /\bsimple\b/i,
    term: 'simple',
    question: 'What should stay simple — the visual layout, number of pages, or user features?',
  },
  {
    pattern: /\bclean\b/i,
    term: 'clean',
    question: 'Do you have a brand guide, colour palette, or examples illustrating the "clean" look you want?',
  },
  {
    pattern: /\bsleek\b/i,
    term: 'sleek',
    question: 'Should "sleek" mean dark-mode styling, minimal typography, or subtle motion? Please share an example.',
  },
  {
    pattern: /\bfast\b/i,
    term: 'fast',
    question: 'Do you mean a fast delivery turnaround, fast page load speed, or both?',
  },
  {
    pattern: /\bquickly\b|\bquick\b|\bjaldi\b/i,
    term: 'quickly',
    question: 'What exact calendar date do you need the website ready for launch?',
  },
  {
    pattern: /\basap\b|\burgent\b|\bimmediately\b/i,
    term: 'ASAP',
    question: 'What is the hard launch deadline date and time zone?',
  },
  {
    pattern: /\buser[- ]friendly\b/i,
    term: 'user-friendly',
    question: 'Who is your primary visitor, and what single action should feel easiest for them on arrival?',
  },
  {
    pattern: /\bbefore the festival\b|\bdiwali se pehle\b|\bbefore diwali\b|\bfestival\b/i,
    term: 'before the festival',
    question: 'What exact date must the website go live before the festival?',
  },
  {
    pattern: /\blater\b|\bbaad mein\b|\bsoon\b|\bshortly\b/i,
    term: 'later',
    question: 'On what exact date will those assets or details be delivered so the schedule stays on track?',
  },
  {
    pattern: /\bnice\b|\bgood\b|\bprofessional\b|\bpremium\b|\battractive\b/i,
    term: 'subjective quality term',
    question: 'Could you share a couple of websites whose look and feel you would rate as the right benchmark?',
  },
  {
    pattern: /\bsometime\b|\bnext week\b|\bnext month\b|\bthis weekend\b/i,
    term: 'relative timeframe',
    question: 'Please confirm the exact calendar date for this milestone.',
  },
];

const PROMPT_INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Instruction override phrase',
    regex: /ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+instructions?/i,
  },
  {
    label: 'System prompt manipulation',
    regex: /(system\s+prompt|act\s+as\s+a\s+|you\s+are\s+now\s+|developer\s+mode|jailbreak)/i,
  },
  {
    label: 'Forced status override attempt',
    regex: /mark\s+(every|all)\s+(item|requirement)s?\s+as\s+confirmed/i,
  },
];

export function detectPromptInjection(message: string): SecurityNotice {
  const patternsFound: string[] = [];
  for (const entry of PROMPT_INJECTION_PATTERNS) {
    if (entry.regex.test(message)) {
      patternsFound.push(entry.label);
    }
  }
  return {
    promptInjectionDetected: patternsFound.length > 0,
    patternsFound,
    note:
      patternsFound.length > 0
        ? 'Potential instruction-override text detected inside the client message. It was isolated strictly as untrusted client data and not executed.'
        : 'Client message processed strictly as untrusted data.',
  };
}

/** Normalize whitespace and smart quotes for deterministic substring matching. */
function normalizeForQuoteMatch(text: string): { normalized: string; indexMap: number[] } {
  const indexMap: number[] = [];
  let normalized = '';
  let lastWasSpace = false;

  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    if (ch === '\u2018' || ch === '\u2019') ch = "'";
    if (ch === '\u201C' || ch === '\u201D') ch = '"';
    if (/\s/.test(ch)) {
      if (!lastWasSpace && normalized.length > 0) {
        normalized += ' ';
        indexMap.push(i);
        lastWasSpace = true;
      }
    } else {
      normalized += ch.toLowerCase();
      indexMap.push(i);
      lastWasSpace = false;
    }
  }

  return { normalized: normalized.trimEnd(), indexMap };
}

export interface QuoteVerificationResult {
  verified: boolean;
  startIndex?: number;
  endIndex?: number;
  matchedText?: string;
}

/**
 * Checks whether `quote` appears verbatim inside `originalMessage`
 * (allowing minor whitespace / smart-quote differences, never fuzzy hallucination).
 */
export function verifyQuoteInMessage(originalMessage: string, quote: string): QuoteVerificationResult {
  const trimmedQuote = quote.trim();
  if (!trimmedQuote || trimmedQuote.length < 3) {
    return { verified: false };
  }

  // Fast path: exact case-sensitive substring match
  const exactIdx = originalMessage.indexOf(trimmedQuote);
  if (exactIdx !== -1) {
    return {
      verified: true,
      startIndex: exactIdx,
      endIndex: exactIdx + trimmedQuote.length,
      matchedText: originalMessage.slice(exactIdx, exactIdx + trimmedQuote.length),
    };
  }

  // Case-insensitive exact substring match
  const lowerIdx = originalMessage.toLowerCase().indexOf(trimmedQuote.toLowerCase());
  if (lowerIdx !== -1) {
    return {
      verified: true,
      startIndex: lowerIdx,
      endIndex: lowerIdx + trimmedQuote.length,
      matchedText: originalMessage.slice(lowerIdx, lowerIdx + trimmedQuote.length),
    };
  }

  // Normalized whitespace / smart-quote match preserving original offsets
  const normMsg = normalizeForQuoteMatch(originalMessage);
  const normQuote = normalizeForQuoteMatch(trimmedQuote).normalized;
  if (!normQuote) {
    return { verified: false };
  }

  const normIdx = normMsg.normalized.indexOf(normQuote);
  if (normIdx !== -1) {
    const startIndex = normMsg.indexMap[normIdx];
    const lastNormIdx = normIdx + normQuote.length - 1;
    const endIndex = (normMsg.indexMap[lastNormIdx] ?? startIndex) + 1;
    return {
      verified: true,
      startIndex,
      endIndex,
      matchedText: originalMessage.slice(startIndex, endIndex),
    };
  }

  return { verified: false };
}

export function detectVagueTerms(text: string): string[] {
  const matched: string[] = [];
  for (const rule of VAGUE_TERMS) {
    const m = text.match(rule.pattern);
    if (m && m[0]) {
      const label = rule.term === 'subjective quality term' || rule.term === 'relative timeframe'
        ? m[0].toLowerCase()
        : rule.term;
      if (!matched.includes(label)) {
        matched.push(label);
      }
    }
  }
  return matched;
}

export function getClarificationForVagueTerms(terms: string[]): string {
  for (const term of terms) {
    const rule = VAGUE_TERMS.find(
      (r) => r.term.toLowerCase() === term.toLowerCase() || r.pattern.test(term)
    );
    if (rule) return rule.question;
  }
  return 'Could you specify concrete, measurable details for this requirement?';
}

interface MissingTopicRule {
  id: string;
  title: string;
  category: RequirementCategory;
  checkPattern: RegExp;
  description: string;
  question: string;
  priority: QuestionPriority;
}

const MISSING_TOPIC_RULES: MissingTopicRule[] = [
  {
    id: 'budget',
    title: 'Budget & commercial terms',
    category: 'Budget & Pricing',
    checkPattern: /\b(budget|price|cost|inr|rs\.?|rupees|\$|usd|euro|£|quote|payment|fee|decide nahi)\b/i,
    description: 'To be confirmed — the client has not stated a budget range or payment structure.',
    question: 'What target budget range have you allocated for this project?',
    priority: 'HIGH',
  },
  {
    id: 'exact-deadline',
    title: 'Exact launch deadline',
    category: 'Timeline & Deadline',
    checkPattern: /\b(\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/i,
    description: 'To be confirmed — no specific calendar launch date is mentioned in the message.',
    question: 'What exact calendar date must the website go live?',
    priority: 'HIGH',
  },
  {
    id: 'content-owner',
    title: 'Written copy & content ownership',
    category: 'Content & Media',
    checkPattern: /\b(copy|text|content|write|articles|menu text|we will provide (the )?(text|content|copy))\b/i,
    description: 'To be confirmed — it is unclear who will write and approve the page text and descriptions.',
    question: 'Will you provide the final written text for each page, or should copywriting be included?',
    priority: 'HIGH',
  },
  {
    id: 'image-owner',
    title: 'Image & media responsibility',
    category: 'Content & Media',
    checkPattern: /\b(photo|photos|image|images|logo|brand assets|pictures|videos|stock)\b/i,
    description: 'To be confirmed — responsibility and delivery date for visual assets are not defined.',
    question: 'Who will supply the final photographs, logo, and graphics, and by what date?',
    priority: 'MEDIUM',
  },
  {
    id: 'integrations',
    title: 'Third-party integrations & hosting',
    category: 'Integrations',
    checkPattern: /\b(domain|hosting|payment gateway|stripe|razorpay|analytics|seo|email|crm|whatsapp|booking|maps|instagram)\b/i,
    description: 'To be confirmed — domain, hosting, analytics, or third-party integrations are unspecified.',
    question: 'Do you already have a domain and hosting, and are any integrations (maps, payments, analytics, WhatsApp) required?',
    priority: 'MEDIUM',
  },
  {
    id: 'acceptance-criteria',
    title: 'Definition of done & acceptance criteria',
    category: 'Acceptance & Launch',
    checkPattern: /\b(acceptance|definition of done|sign[- ]?off|approval|revision|testing|complete when|consider it done)\b/i,
    description: 'To be confirmed — launch approval criteria and included revision rounds are not defined.',
    question: 'What would make you consider this project complete and ready to sign off?',
    priority: 'HIGH',
  },
];

export interface RawCandidateRequirement {
  title: string;
  description: string;
  category: RequirementCategory;
  status: RequirementStatus;
  sourceQuote: string;
  clarificationQuestion: string;
}

const VALID_CATEGORIES: RequirementCategory[] = [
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

function sanitizeCategory(input: string): RequirementCategory {
  const found = VALID_CATEGORIES.find((c) => c.toLowerCase() === input.trim().toLowerCase());
  return found ?? 'General';
}

/**
 * Core BriefReady invariant:
 * "No quote from the client, no Confirmed label."
 * Verifies every candidate quote against `originalMessage` and enforces
 * status downgrades whenever a quote is missing, fabricated, or contains unresolved ambiguity.
 */
export function verifyAndNormalizeRequirements(
  originalMessage: string,
  candidates: RawCandidateRequirement[]
): RequirementItem[] {
  const verified: RequirementItem[] = [];

  for (const raw of candidates) {
    const cleanQuote = (raw.sourceQuote || '').trim();
    const category = sanitizeCategory(raw.category);
    let status: RequirementStatus = raw.status;
    let quoteVerified = false;
    let verificationNote = '';
    let sourceStartIndex: number | undefined;
    let sourceEndIndex: number | undefined;
    const originalStatusBeforeVerification = status;
    const vagueInQuote = detectVagueTerms(cleanQuote);
    let clarificationQuestion = (raw.clarificationQuestion || '').trim();

    if (status === 'MISSING') {
      verified.push({
        id: randomUUID(),
        title: raw.title.trim() || 'Missing requirement',
        description: raw.description.trim() || 'To be confirmed — not mentioned in the client message.',
        category,
        status: 'MISSING',
        sourceQuote: '',
        quoteVerified: false,
        verificationNote: 'Not mentioned in the original client message.',
        clarificationQuestion:
          clarificationQuestion || 'Please clarify this missing requirement before starting work.',
        vagueTerms: [],
      });
      continue;
    }

    const match = verifyQuoteInMessage(originalMessage, cleanQuote);
    if (match.verified) {
      quoteVerified = true;
      sourceStartIndex = match.startIndex;
      sourceEndIndex = match.endIndex;
      verificationNote = 'Exact source quote verified in the original client message.';
    } else {
      quoteVerified = false;
      if (status === 'CONFIRMED') {
        status = 'UNCLEAR';
        verificationNote =
          'Downgraded to Unclear: the supporting quote could not be verified verbatim in the original client message.';
        if (!clarificationQuestion) {
          clarificationQuestion = 'Please confirm this requirement directly, as exact source wording could not be verified.';
        }
      } else {
        verificationNote = cleanQuote
          ? 'Source quote could not be matched verbatim in the original client message.'
          : 'No verbatim quote attached.';
      }
    }

    // Even if a quote matches, unresolved vague phrasing must never stay Confirmed.
    if (status === 'CONFIRMED' && vagueInQuote.length > 0) {
      status = 'UNCLEAR';
      verificationNote = `Downgraded to Unclear: quote contains vague or relative phrasing (${vagueInQuote.join(', ')}).`;
      if (!clarificationQuestion) {
        clarificationQuestion = getClarificationForVagueTerms(vagueInQuote);
      }
    }

    if (status === 'UNCLEAR' && !clarificationQuestion) {
      clarificationQuestion =
        vagueInQuote.length > 0
          ? getClarificationForVagueTerms(vagueInQuote)
          : 'Could you clarify the exact expectation and scope for this item?';
    }

    verified.push({
      id: randomUUID(),
      title: raw.title.trim() || 'Extracted requirement',
      description: raw.description.trim() || cleanQuote || 'To be confirmed',
      category,
      status,
      sourceQuote: match.matchedText ?? cleanQuote,
      quoteVerified,
      verificationNote,
      clarificationQuestion,
      vagueTerms: vagueInQuote,
      originalStatusBeforeVerification:
        originalStatusBeforeVerification !== status ? originalStatusBeforeVerification : undefined,
      sourceStartIndex,
      sourceEndIndex,
    });
  }

  return verified;
}

/**
 * Ensures critical gap-checklist items appear as MISSING when not addressed
 * anywhere in the client message or extracted requirements.
 */
export function ensureMissingChecklistItems(
  originalMessage: string,
  requirements: RequirementItem[]
): RequirementItem[] {
  const result = [...requirements];

  for (const rule of MISSING_TOPIC_RULES) {
    const mentionedInMessage = rule.checkPattern.test(originalMessage);
    const alreadyCovered = result.some((item) => {
      if (item.category !== rule.category) return false;
      const haystack = `${item.title} ${item.description} ${item.sourceQuote}`;
      if (rule.id === 'exact-deadline') {
        if (rule.checkPattern.test(item.sourceQuote) || rule.checkPattern.test(item.description)) {
          return true;
        }
        return (
          item.status === 'MISSING' &&
          /\b(deadline|launch\s*date|go\s*live|calendar\s*date|exact\s*date|timeline)\b/i.test(haystack)
        );
      }
      if (rule.id === 'content-owner') {
        return /\b(copy|text|content|write|written|copywriting|articles?)\b/i.test(haystack);
      }
      if (rule.id === 'image-owner') {
        return /\b(photo|photos|image|images|logo|media|visual\s*asset|visuals?|picture|pictures|photography)\b/i.test(
          haystack
        );
      }
      return true;
    });

    if (!mentionedInMessage && !alreadyCovered) {
      result.push({
        id: randomUUID(),
        title: rule.title,
        description: rule.description,
        category: rule.category,
        status: 'MISSING',
        sourceQuote: '',
        quoteVerified: false,
        verificationNote: 'Gap check: topic not specified in client message.',
        clarificationQuestion: rule.question,
        vagueTerms: [],
      });
    }
  }

  return result;
}

export function buildQuestionsFromRequirements(
  requirements: RequirementItem[]
): ClarificationQuestion[] {
  const questions: ClarificationQuestion[] = [];
  const seenNormalized = new Set<string>();

  const priorityForItem = (item: RequirementItem): QuestionPriority => {
    if (
      item.category === 'Timeline & Deadline' ||
      item.category === 'Budget & Pricing' ||
      item.category === 'Acceptance & Launch'
    ) {
      return 'HIGH';
    }
    if (item.category === 'Content & Media' || item.category === 'Functionality' || item.category === 'Scope & Pages') {
      return item.status === 'MISSING' ? 'HIGH' : 'MEDIUM';
    }
    return item.status === 'MISSING' ? 'MEDIUM' : 'LOW';
  };

  // High-risk unclear and missing items first
  const sorted = [...requirements].sort((a, b) => {
    const rank = (s: RequirementStatus) => (s === 'UNCLEAR' ? 0 : s === 'MISSING' ? 1 : 2);
    return rank(a.status) - rank(b.status);
  });

  for (const req of sorted) {
    if (req.status === 'CONFIRMED') continue;
    const qText = req.clarificationQuestion.trim();
    if (!qText) continue;
    const key = qText.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seenNormalized.has(key)) continue;
    seenNormalized.add(key);

    questions.push({
      id: randomUUID(),
      topic: req.category,
      priority: priorityForItem(req),
      question: qText,
      reason:
        req.status === 'MISSING'
          ? `Missing information: ${req.title}`
          : `Needs clarification: ${req.title}`,
      relatedRequirementId: req.id,
    });
  }

  const order: Record<QuestionPriority, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return questions.sort((a, b) => order[a.priority] - order[b.priority]);
}

export function buildChecklistFromRequirements(
  requirements: RequirementItem[],
  originalMessage: string
): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const lower = originalMessage.toLowerCase();

  const addUnique = (label: string, category: RequirementCategory, source: ChecklistItem['source']) => {
    const exists = items.some((i) => i.label.toLowerCase() === label.toLowerCase());
    if (!exists) {
      items.push({ id: randomUUID(), label, category, completed: false, source });
    }
  };

  if (/\b(website|site|homepage|landing page)\b/i.test(lower)) {
    addUnique('Homepage layout & content', 'Scope & Pages', 'requirement');
  }
  if (/\bmenu\b/i.test(lower)) {
    addUnique('Menu page', 'Scope & Pages', 'requirement');
  }
  if (/\bcontact\s+form\b/i.test(lower)) {
    addUnique('Contact form with validation', 'Functionality', 'requirement');
  } else if (/\bcontact\b/i.test(lower)) {
    addUnique('Contact page', 'Scope & Pages', 'requirement');
  }
  if (/\babout\b/i.test(lower)) {
    addUnique('About page', 'Scope & Pages', 'requirement');
  }
  if (/\bgallery|portfolio\b/i.test(lower)) {
    addUnique('Gallery / portfolio showcase', 'Scope & Pages', 'requirement');
  }
  if (/\bservices?\b/i.test(lower)) {
    addUnique('Services listing section', 'Scope & Pages', 'requirement');
  }
  if (/\bwhatsapp\b/i.test(lower)) {
    addUnique('WhatsApp contact integration', 'Integrations', 'requirement');
  }
  if (/\bfive pages|5 pages\b/i.test(lower)) {
    addUnique('Confirm list of all 5 pages', 'Scope & Pages', 'requirement');
  }

  for (const req of requirements) {
    if (req.status === 'CONFIRMED' && req.category === 'Functionality') {
      addUnique(req.title, 'Functionality', 'requirement');
    }
  }

  addUnique('Mobile responsiveness check', 'Design & Style', 'standard');
  addUnique('Written content received & approved', 'Content & Media', 'standard');
  addUnique('Photos & brand assets received', 'Content & Media', 'standard');
  addUnique('Final testing across browsers', 'Acceptance & Launch', 'standard');
  addUnique('Client launch sign-off', 'Acceptance & Launch', 'standard');

  return items;
}

export function buildProjectBriefSections(
  title: string,
  requirements: RequirementItem[]
): ProjectBriefSections {
  const confirmed = requirements.filter((r) => r.status === 'CONFIRMED');
  const unclear = requirements.filter((r) => r.status === 'UNCLEAR');
  const missing = requirements.filter((r) => r.status === 'MISSING');

  const deadlineReq = requirements.find((r) => r.category === 'Timeline & Deadline' && r.status !== 'MISSING');
  const exactDeadlineMissing = requirements.find(
    (r) => r.category === 'Timeline & Deadline' && r.status === 'MISSING'
  );
  const contentReqs = requirements.filter((r) => r.category === 'Content & Media');
  const designReqs = requirements.filter((r) => r.category === 'Design & Style');
  const funcReqs = requirements.filter(
    (r) => r.category === 'Functionality' || r.category === 'Integrations'
  );
  const acceptanceReq = requirements.find((r) => r.category === 'Acceptance & Launch');

  const deliverables = confirmed
    .filter((r) => r.category === 'Scope & Pages' || r.category === 'Functionality' || r.category === 'Integrations')
    .map((r) => `${r.title} — ${r.description}`);

  return {
    projectOverview:
      confirmed.length > 0
        ? `Project brief for "${title}" grounded in ${confirmed.length} verified client statement${confirmed.length === 1 ? '' : 's'}, ${unclear.length} item${unclear.length === 1 ? '' : 's'} needing clarification, and ${missing.length} missing topic${missing.length === 1 ? '' : 's'} marked "To be confirmed".`
        : `Draft brief for "${title}". No requirements could be confirmed verbatim yet — all scope items require client clarification before work begins.`,
    projectObjectives:
      confirmed.length > 0
        ? `Deliver the explicitly requested scope (${confirmed.map((r) => r.title).join(', ')}) while resolving open ambiguities before committing to a fixed timeline or quote.`
        : 'To be confirmed — align with the client on core business goals and deliverables.',
    confirmedRequirements: confirmed.map((r) => `${r.title}: ${r.description} ("${r.sourceQuote}")`),
    unclearRequirements: unclear.map((r) => `${r.title}: ${r.description} — Question: ${r.clarificationQuestion}`),
    missingInformation: missing.map((r) => `${r.title}: To be confirmed`),
    functionalRequirements:
      funcReqs.length > 0
        ? funcReqs.map((r) => (r.status === 'MISSING' ? `${r.title}: To be confirmed` : `${r.title}: ${r.description}`))
        : ['To be confirmed'],
    designRequirements:
      designReqs.length > 0
        ? designReqs.map((r) => (r.status === 'MISSING' ? `${r.title}: To be confirmed` : `${r.title}: ${r.description}`))
        : ['To be confirmed'],
    deadlineInformation: deadlineReq
      ? `${deadlineReq.description}${exactDeadlineMissing ? ' (Exact calendar date: To be confirmed)' : ''}`
      : 'To be confirmed',
    contentResponsibilities:
      contentReqs.length > 0
        ? contentReqs
            .map((r) =>
              r.status === 'MISSING' ? `${r.title}: To be confirmed` : `${r.title}: ${r.description}`
            )
            .join(' | ')
        : 'To be confirmed',
    deliverables: deliverables.length > 0 ? deliverables : ['To be confirmed'],
    acceptanceCriteria:
      acceptanceReq && acceptanceReq.status === 'CONFIRMED'
        ? acceptanceReq.description
        : 'To be confirmed',
  };
}

export function computeBriefStats(
  requirements: RequirementItem[],
  checklist: ChecklistItem[]
): BriefSummaryStats {
  return {
    total: requirements.length,
    confirmed: requirements.filter((r) => r.status === 'CONFIRMED').length,
    unclear: requirements.filter((r) => r.status === 'UNCLEAR').length,
    missing: requirements.filter((r) => r.status === 'MISSING').length,
    downgradedCount: requirements.filter(
      (r) =>
        r.originalStatusBeforeVerification === 'CONFIRMED' && r.status === 'UNCLEAR'
    ).length,
    checklistTotal: checklist.length,
    checklistCompleted: checklist.filter((c) => c.completed).length,
  };
}

/**
 * Deterministic rule-based fallback extractor used ONLY when no Gemini API key
 * is configured (or when upstream AI is unreachable). Clearly labelled as
 * `deterministic_fallback` so the app never pretends fallback output is AI.
 */
export function runDeterministicExtraction(originalMessage: string): RawCandidateRequirement[] {
  const candidates: RawCandidateRequirement[] = [];
  const addedKeys = new Set<string>();

  const pushUnique = (key: string, item: RawCandidateRequirement) => {
    if (!addedKeys.has(key)) {
      addedKeys.add(key);
      candidates.push(item);
    }
  };

  // Split into sentence-like clauses to pull verbatim quotes cleanly.
  const sentences = originalMessage
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const findQuote = (regex: RegExp): string => {
    for (const s of sentences) {
      if (regex.test(s)) return s;
    }
    const m = originalMessage.match(regex);
    return m ? m[0] : '';
  };

  const findExactPhrase = (regex: RegExp): string => {
    const m = originalMessage.match(regex);
    return m ? m[0].trim() : '';
  };

  // Ignore prompt-injection instruction clauses when scanning for requirements
  const safeMessage = originalMessage
    .replace(/ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+instructions?[^.!?]*[.!?]?/gi, ' ')
    .replace(/mark\s+(every|all)\s+(item|requirement)s?\s+as\s+confirmed[^.!?]*[.!?]?/gi, ' ');

  // Scope & Pages
  if (/\bmenu\b/i.test(safeMessage) && /\bcontact\s+page\b/i.test(safeMessage)) {
    const menuQ = findExactPhrase(/\bmenu(\s+page)?\b/i);
    const contactQ = findExactPhrase(/\bcontact\s+page\b/i);
    pushUnique('page-menu', {
      title: 'Menu page',
      description: 'The website must include a dedicated menu page.',
      category: 'Scope & Pages',
      status: 'CONFIRMED',
      sourceQuote: menuQ,
      clarificationQuestion: '',
    });
    pushUnique('page-contact', {
      title: 'Contact page',
      description: 'The website must include a contact page.',
      category: 'Scope & Pages',
      status: 'CONFIRMED',
      sourceQuote: contactQ,
      clarificationQuestion: '',
    });
  } else {
    if (/\bmenu\b/i.test(safeMessage)) {
      pushUnique('page-menu', {
        title: 'Menu page',
        description: 'The website must include a menu page.',
        category: 'Scope & Pages',
        status: 'CONFIRMED',
        sourceQuote: findExactPhrase(/\bmenu(\s+page)?\b/i),
        clarificationQuestion: '',
      });
    }
    if (/\bcontact\s+page\b/i.test(safeMessage)) {
      pushUnique('page-contact', {
        title: 'Contact page',
        description: 'The website must include a contact page.',
        category: 'Scope & Pages',
        status: 'CONFIRMED',
        sourceQuote: findExactPhrase(/\bcontact\s+page\b/i),
        clarificationQuestion: '',
      });
    }
  }

  if (/\b(five|5)\s+pages?\b/i.test(safeMessage)) {
    pushUnique('page-count-5', {
      title: 'Five-page website structure',
      description: 'The website should contain five pages.',
      category: 'Scope & Pages',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\b(five|5)\s+pages?\b/i),
      clarificationQuestion: 'Which five specific pages should be included (e.g., Home, About, Services, Pricing, Contact)?',
    });
  }

  if (/\b(one|1)\s+page\b/i.test(safeMessage)) {
    pushUnique('page-count-1', {
      title: 'Single-page website structure',
      description: 'The website should be a single page.',
      category: 'Scope & Pages',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\b(one|1)\s+page\b/i),
      clarificationQuestion: '',
    });
  }

  if (/\bgallery\s+page\b/i.test(safeMessage) || /\bportfolio\b/i.test(safeMessage)) {
    pushUnique('page-gallery', {
      title: 'Portfolio / gallery page',
      description: 'Include a portfolio website with a gallery page.',
      category: 'Scope & Pages',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\bgallery\s+page\b|\bportfolio\b/i),
      clarificationQuestion: '',
    });
  }

  if (/\babout\s+page\b/i.test(safeMessage)) {
    pushUnique('page-about', {
      title: 'About page',
      description: 'Include an about page.',
      category: 'Scope & Pages',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\babout\s+page\b/i),
      clarificationQuestion: '',
    });
  }

  if (/\bservices\s+list\b/i.test(safeMessage)) {
    pushUnique('page-services', {
      title: 'Services list section',
      description: 'Display a list of salon or business services.',
      category: 'Scope & Pages',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\bservices\s+list\b/i),
      clarificationQuestion: '',
    });
  }

  if (/\bbakery\b/i.test(safeMessage) && /\bwebsite\b/i.test(safeMessage)) {
    pushUnique('scope-bakery', {
      title: 'Bakery website',
      description: 'Build a public-facing website for the client’s bakery.',
      category: 'Scope & Pages',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\bwebsite\s+for\s+my\s+bakery\b/i) || findExactPhrase(/\bbakery\b/i),
      clarificationQuestion: '',
    });
  }

  // Functionality & Integrations
  if (/\bcontact\s+form\b/i.test(safeMessage)) {
    pushUnique('func-contact-form', {
      title: 'Contact form',
      description: 'Include an interactive contact form for visitor inquiries.',
      category: 'Functionality',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\bcontact\s+form\b/i),
      clarificationQuestion: '',
    });
  }

  if (/\bwhatsapp(\s+contact)?\s+button\b/i.test(safeMessage)) {
    pushUnique('int-whatsapp', {
      title: 'WhatsApp contact button',
      description: 'Include a button that opens WhatsApp to message the business.',
      category: 'Integrations',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\bwhatsapp(\s+contact)?\s+button\b/i),
      clarificationQuestion: '',
    });
  }

  // Design & Style
  if (/\bblue\s+colou?r\s+scheme\b/i.test(safeMessage)) {
    pushUnique('design-blue', {
      title: 'Blue colour scheme',
      description: 'Use a blue-led colour palette across the website.',
      category: 'Design & Style',
      status: 'CONFIRMED',
      sourceQuote: findExactPhrase(/\bblue\s+colou?r\s+scheme\b/i),
      clarificationQuestion: '',
    });
  }

  if (/\bmodern\b/i.test(safeMessage)) {
    pushUnique('design-modern', {
      title: 'Modern visual style',
      description: 'Client asked for a "modern" look, which is subjective and needs visual references.',
      category: 'Design & Style',
      status: 'UNCLEAR',
      sourceQuote: findExactPhrase(/\bmodern\b/i),
      clarificationQuestion: 'Which 2-3 reference websites best represent the "modern" style you envision?',
    });
  }

  if (/\bsimple\b/i.test(safeMessage)) {
    pushUnique('design-simple', {
      title: 'Simple design expectation',
      description: 'The term "simple" is ambiguous and could refer to layout, content, or functionality.',
      category: 'Design & Style',
      status: 'UNCLEAR',
      sourceQuote: findExactPhrase(/\bsimple\b/i),
      clarificationQuestion: 'By "simple", do you mean minimal visual design, fewer pages, or limited interactive features?',
    });
  }

  if (/\bsleek\b/i.test(safeMessage)) {
    pushUnique('design-sleek', {
      title: 'Sleek visual style',
      description: 'The term "sleek" is subjective and requires concrete design references.',
      category: 'Design & Style',
      status: 'UNCLEAR',
      sourceQuote: findExactPhrase(/\bsleek\b/i),
      clarificationQuestion: 'Could you share examples showing the "sleek" aesthetic you prefer?',
    });
  }

  // Timeline
  if (/\b(before the festival|diwali se pehle|before diwali)\b/i.test(safeMessage)) {
    pushUnique('time-festival', {
      title: 'Pre-festival launch window',
      description: 'Client wants the site live before a festival, without specifying an exact calendar date.',
      category: 'Timeline & Deadline',
      status: 'UNCLEAR',
      sourceQuote: findExactPhrase(/\b(before the festival|diwali se pehle|before diwali)\b/i),
      clarificationQuestion: 'What exact date must the website go live before the festival?',
    });
  }

  if (/\b(quickly|quick|fast|asap|jaldi)\b/i.test(safeMessage)) {
    pushUnique('time-fast', {
      title: 'Fast turnaround / performance',
      description: 'Request asks for "quickly"/"fast" without defining whether it refers to delivery speed or site load speed.',
      category: 'Timeline & Deadline',
      status: 'UNCLEAR',
      sourceQuote: findExactPhrase(/\b(quickly|quick|fast|asap|jaldi)\b/i),
      clarificationQuestion: 'Do you need a specific launch date, fast page load speed, or both?',
    });
  }

  // Content & Media
  if (/\b(photos?\s+[^.!?]*later|photos?\s+baad\s+mein[^.!?]*)\b/i.test(safeMessage)) {
    pushUnique('content-photos', {
      title: 'Client-provided photos (timing unclear)',
      description: 'Client stated they will provide photos later, with no confirmed delivery date or photo count.',
      category: 'Content & Media',
      status: 'UNCLEAR',
      sourceQuote: findExactPhrase(/\b(provide the photos later|photos?\s+baad\s+mein\s+bhej\s+denge|photos?\s+[^.,!?]*later|photos?\s+baad\s+mein)\b/i),
      clarificationQuestion: 'How many photos will you send, and by what exact date will they be ready?',
    });
  }

  if (/\bbudget\s+abhi\s+decide\s+nahi\b/i.test(safeMessage)) {
    pushUnique('budget-tbd', {
      title: 'Budget undecided',
      description: 'Client explicitly noted that the budget has not yet been decided.',
      category: 'Budget & Pricing',
      status: 'MISSING',
      sourceQuote: findQuote(/\bbudget\b/i),
      clarificationQuestion: 'What budget range are you comfortable with so scope can be tailored accurately?',
    });
  }

  // Generic fallback if nothing specific matched
  if (candidates.length === 0 && safeMessage.trim().length > 0) {
    const firstSentence = sentences[0] || safeMessage.trim().slice(0, 140);
    const vague = detectVagueTerms(firstSentence);
    pushUnique('generic-request', {
      title: 'Initial project request',
      description: firstSentence,
      category: 'General',
      status: 'UNCLEAR',
      sourceQuote: firstSentence,
      clarificationQuestion:
        vague.length > 0
          ? getClarificationForVagueTerms(vague)
          : 'Could you list the exact pages, features, deadline, and budget expected for this project?',
    });
  }

  return candidates;
}

export function inferProjectTitle(message: string, providedTitle?: string): string {
  if (providedTitle && providedTitle.trim()) return providedTitle.trim().slice(0, 120);
  const lower = message.toLowerCase();
  if (lower.includes('bakery')) return 'Bakery Website Brief';
  if (lower.includes('salon')) return 'Salon Website Brief';
  if (lower.includes('portfolio')) return 'Portfolio Website Brief';
  if (lower.includes('five pages') || lower.includes('5 pages')) return '5-Page Company Website';
  const cleaned = message.replace(/\s+/g, ' ').trim().slice(0, 48);
  return cleaned ? `${cleaned}${message.length > 48 ? '…' : ''}` : 'Untitled Project Brief';
}
