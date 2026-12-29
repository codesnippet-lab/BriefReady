import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { MAX_MESSAGE_LENGTH, type FollowUpReply, type HealthResponse, type RequirementItem } from '../src/types/brief.ts';
import { computeFollowUpDiff, detectContradictions } from './contradictions.ts';
import { BriefDatabase } from './db.ts';
import { analyzeClientMessage, GEMINI_MODEL, isGeminiConfigured } from './extractor.ts';
import { generateBriefPdfBuffer } from './pdf.ts';
import { verifyAndNormalizeRequirements } from './verifier.ts';

const analyzeSchema = z.object({
  message: z
    .string()
    .trim()
    .min(10, 'Client message must be at least 10 characters long.')
    .max(MAX_MESSAGE_LENGTH, `Client message cannot exceed ${MAX_MESSAGE_LENGTH.toLocaleString()} characters.`),
  title: z.string().trim().max(120).optional(),
  clientName: z.string().trim().max(120).optional(),
  saveImmediately: z.boolean().optional(),
});

const requirementSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000),
  category: z.enum([
    'Scope & Pages',
    'Functionality',
    'Design & Style',
    'Timeline & Deadline',
    'Content & Media',
    'Budget & Pricing',
    'Integrations',
    'Acceptance & Launch',
    'General',
  ]),
  status: z.enum(['CONFIRMED', 'UNCLEAR', 'MISSING']),
  sourceQuote: z.string().max(4000).default(''),
  quoteVerified: z.boolean().optional(),
  verificationNote: z.string().max(1000).optional(),
  clarificationQuestion: z.string().max(1000).default(''),
  vagueTerms: z.array(z.string()).optional(),
  originalStatusBeforeVerification: z.enum(['CONFIRMED', 'UNCLEAR', 'MISSING']).optional(),
  sourceStartIndex: z.number().optional(),
  sourceEndIndex: z.number().optional(),
});

const questionSchema = z.object({
  id: z.string().min(1),
  topic: z.enum([
    'Scope & Pages',
    'Functionality',
    'Design & Style',
    'Timeline & Deadline',
    'Content & Media',
    'Budget & Pricing',
    'Integrations',
    'Acceptance & Launch',
    'General',
  ]),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  question: z.string().trim().min(1).max(1000),
  reason: z.string().max(500).default(''),
  relatedRequirementId: z.string().optional(),
});

const checklistItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(300),
  category: z.enum([
    'Scope & Pages',
    'Functionality',
    'Design & Style',
    'Timeline & Deadline',
    'Content & Media',
    'Budget & Pricing',
    'Integrations',
    'Acceptance & Launch',
    'General',
  ]),
  completed: z.boolean(),
  source: z.enum(['requirement', 'standard', 'custom']),
});

const briefSectionsSchema = z.object({
  projectOverview: z.string().max(5000),
  projectObjectives: z.string().max(5000),
  confirmedRequirements: z.array(z.string()),
  unclearRequirements: z.array(z.string()),
  missingInformation: z.array(z.string()),
  functionalRequirements: z.array(z.string()),
  designRequirements: z.array(z.string()),
  deadlineInformation: z.string().max(2000),
  contentResponsibilities: z.string().max(2000),
  deliverables: z.array(z.string()),
  acceptanceCriteria: z.string().max(3000),
});

const updateBriefSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  clientName: z.string().trim().min(1).max(120).optional(),
  requirements: z.array(requirementSchema).optional(),
  questions: z.array(questionSchema).optional(),
  checklist: z.array(checklistItemSchema).optional(),
  briefSections: briefSectionsSchema.optional(),
});

const followUpSchema = z.object({
  message: z
    .string()
    .trim()
    .min(5, 'Follow-up reply must be at least 5 characters long.')
    .max(4000, 'Follow-up reply cannot exceed 4,000 characters.'),
  sender: z.string().trim().max(80).optional(),
});

export interface CreateAppOptions {
  dbPath?: string;
  skipSeed?: boolean;
  forceFallback?: boolean;
}

function safeFileSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'briefready-project';
}

export function createApiApp(options: CreateAppOptions = {}) {
  const app = express();
  const db = new BriefDatabase(options.dbPath);

  if (!options.skipSeed) {
    db.seedIfFresh();
  }

  app.use(express.json({ limit: '1mb' }));

  // Basic security headers suited for iframe preview + API routes
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Optional CORS allowlist for separate frontend/backend deployments
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const allowedOrigin = process.env.ALLOWED_ORIGIN?.trim();
    if (allowedOrigin && req.headers.origin === allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    const aiConfigured = !options.forceFallback && isGeminiConfigured();
    const payload: HealthResponse = {
      status: 'ok',
      database: 'connected',
      aiConfigured,
      aiMode: aiConfigured ? 'gemini_ai' : 'deterministic_fallback',
      aiModel: aiConfigured ? GEMINI_MODEL : 'Rule-Based Verifier',
      maxInputLength: MAX_MESSAGE_LENGTH,
      timestamp: new Date().toISOString(),
    };
    res.json(payload);
  });

  app.get('/api/activity', (_req: Request, res: Response) => {
    const activity = db.listRecentActivity(15);
    res.json({ activity });
  });

  app.get('/api/briefs', (_req: Request, res: Response) => {
    const briefs = db.listBriefs();
    const activity = db.listRecentActivity(12);
    res.json({ briefs, activity });
  });

  app.get('/api/briefs/:id', (req: Request, res: Response) => {
    const brief = db.getBrief(req.params.id);
    if (!brief) {
      res.status(404).json({ error: 'Brief not found.' });
      return;
    }
    res.json({ brief });
  });

  app.post('/api/briefs/analyze', async (req: Request, res: Response) => {
    const parsed = analyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid request payload.';
      res.status(400).json({ error: firstIssue, details: parsed.error.issues });
      return;
    }

    try {
      const analyzed = await analyzeClientMessage({
        originalMessage: parsed.data.message,
        title: parsed.data.title,
        clientName: parsed.data.clientName,
        forceFallback: options.forceFallback,
      });

      const shouldSave = parsed.data.saveImmediately !== false;
      const withContradictions = {
        ...analyzed,
        followUpReplies: [],
        contradictions: detectContradictions(analyzed.originalMessage),
      };
      const brief = shouldSave ? db.saveBrief(withContradictions) : withContradictions;
      res.status(201).json({ brief, saved: shouldSave });
    } catch (err) {
      console.error('[BriefReady] Error analyzing request:', err);
      res.status(500).json({ error: 'Unable to analyze client request right now. Please try again.' });
    }
  });

  app.post('/api/briefs/:id/follow-up', async (req: Request, res: Response) => {
    const existing = db.getBrief(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Brief not found.' });
      return;
    }

    const parsed = followUpSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid follow-up reply.';
      res.status(400).json({ error: firstIssue, details: parsed.error.issues });
      return;
    }

    try {
      const reply: FollowUpReply = {
        id: randomUUID(),
        sender: parsed.data.sender?.trim() || existing.clientName,
        message: parsed.data.message,
        createdAt: new Date().toISOString(),
      };
      const nextReplies = [...(existing.followUpReplies ?? []), reply];
      const combinedMessage = [
        existing.originalMessage,
        ...nextReplies.map((r) => r.message),
      ].join('\n\n');

      const reAnalyzed = await analyzeClientMessage({
        originalMessage: combinedMessage,
        title: existing.title,
        clientName: existing.clientName,
        forceFallback: options.forceFallback,
      });

      const contradictions = detectContradictions(combinedMessage);
      const diff = computeFollowUpDiff(
        existing.requirements,
        reAnalyzed.requirements,
        contradictions.length
      );

      // Keep any user-completed custom checklist labels while merging refreshed requirements
      const completedLabels = new Set(
        existing.checklist.filter((c) => c.completed).map((c) => c.label.toLowerCase())
      );
      const mergedChecklist = reAnalyzed.checklist.map((item) => ({
        ...item,
        completed: item.completed || completedLabels.has(item.label.toLowerCase()),
      }));

      const updated = db.updateBrief(
        req.params.id,
        {
          requirements: reAnalyzed.requirements,
          questions: reAnalyzed.questions,
          checklist: mergedChecklist,
          briefSections: reAnalyzed.briefSections,
          securityNotice: reAnalyzed.securityNotice,
          followUpReplies: nextReplies,
        },
        'Client follow-up analyzed'
      );

      res.status(200).json({ brief: updated, diff, contradictions });
    } catch (err) {
      console.error('[BriefReady] Follow-up analysis error:', err);
      res.status(500).json({ error: 'Unable to analyze follow-up reply right now.' });
    }
  });

  app.put('/api/briefs/:id', (req: Request, res: Response) => {
    const existing = db.getBrief(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Brief not found.' });
      return;
    }

    const parsed = updateBriefSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Invalid update payload.';
      res.status(400).json({ error: firstIssue, details: parsed.error.issues });
      return;
    }

    let nextRequirements: RequirementItem[] | undefined;
    // Re-enforce quote verification whenever requirements are updated via the API
    if (parsed.data.requirements) {
      const incoming = parsed.data.requirements;
      const reVerified = verifyAndNormalizeRequirements(
        existing.originalMessage,
        incoming.map((r) => ({
          title: r.title,
          description: r.description,
          category: r.category,
          status: r.status,
          sourceQuote: r.sourceQuote,
          clarificationQuestion: r.clarificationQuestion,
        }))
      );
      nextRequirements = reVerified.map((item, idx) => ({
        ...item,
        id: incoming[idx].id,
      }));
    }

    const updated = db.updateBrief(req.params.id, {
      ...parsed.data,
      requirements: nextRequirements,
    });

    if (!updated) {
      res.status(404).json({ error: 'Brief not found.' });
      return;
    }
    res.json({ brief: updated });
  });

  app.delete('/api/briefs/:id', (req: Request, res: Response) => {
    const deleted = db.deleteBrief(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Brief not found.' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  app.get('/api/briefs/:id/pdf', async (req: Request, res: Response) => {
    const brief = db.getBrief(req.params.id);
    if (!brief) {
      res.status(404).json({ error: 'Brief not found.' });
      return;
    }

    try {
      const pdfBuffer = await generateBriefPdfBuffer(brief);
      const filename = `${safeFileSlug(brief.title)}.pdf`;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.end(pdfBuffer);
    } catch (err) {
      console.error('[BriefReady] PDF generation error:', err);
      res.status(500).json({ error: 'Failed to export brief as PDF.' });
    }
  });

  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return { app, db };
}
