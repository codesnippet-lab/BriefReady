import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ActivityItem, BriefRecord } from '../src/types/brief.ts';
import { detectContradictions } from './contradictions.ts';
import {
  buildChecklistFromRequirements,
  buildProjectBriefSections,
  buildQuestionsFromRequirements,
  computeBriefStats,
  detectPromptInjection,
  ensureMissingChecklistItems,
  runDeterministicExtraction,
  verifyAndNormalizeRequirements,
} from './verifier.ts';

export class BriefDatabase {
  private db: DatabaseSync;

  constructor(dbFilePath?: string) {
    const resolvedPath = dbFilePath ?? path.resolve(process.cwd(), 'data', 'briefready.sqlite');
    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }
    this.db = new DatabaseSync(resolvedPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS briefs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        client_name TEXT NOT NULL DEFAULT 'Unspecified Client',
        original_message TEXT NOT NULL,
        analysis_source TEXT NOT NULL,
        analysis_model TEXT NOT NULL,
        analysis_notice TEXT NOT NULL,
        requirements_json TEXT NOT NULL,
        questions_json TEXT NOT NULL,
        checklist_json TEXT NOT NULL,
        brief_sections_json TEXT NOT NULL,
        security_notice_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS activity_log (
        id TEXT PRIMARY KEY,
        brief_id TEXT,
        brief_title TEXT NOT NULL,
        action TEXT NOT NULL,
        detail TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    // Idempotent column migration for existing SQLite databases
    const cols = this.db.prepare('PRAGMA table_info(briefs)').all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'follow_ups_json')) {
      this.db.exec(`ALTER TABLE briefs ADD COLUMN follow_ups_json TEXT NOT NULL DEFAULT '[]'`);
    }
  }

  /**
   * Seeds realistic demo briefs strictly once on initial boot so the dashboard
   * reflects real SQLite data immediately, while still allowing users to delete all briefs.
   */
  public seedIfFresh(): void {
    const row = this.db
      .prepare('SELECT value FROM app_meta WHERE key = ?')
      .get('seeded_v1') as { value: string } | undefined;

    if (row) return;

    const samples = [
      {
        title: 'Artisan Crumb Bakery Website',
        clientName: 'Artisan Crumb Bakery',
        originalMessage:
          'Hi, I need a website for my bakery with a menu and contact page. It should look modern. I need it before the festival. We will provide the photos later.',
      },
      {
        title: 'ClearPath 5-Page Brochure Site',
        clientName: 'ClearPath Logistics',
        originalMessage:
          'I need a website with five pages, a contact form and a blue colour scheme.',
      },
    ];

    for (const sample of samples) {
      const raw = runDeterministicExtraction(sample.originalMessage);
      const verified = verifyAndNormalizeRequirements(sample.originalMessage, raw);
      const requirements = ensureMissingChecklistItems(sample.originalMessage, verified);
      const questions = buildQuestionsFromRequirements(requirements);
      const checklist = buildChecklistFromRequirements(requirements, sample.originalMessage);
      const briefSections = buildProjectBriefSections(sample.title, requirements);
      const securityNotice = detectPromptInjection(sample.originalMessage);
      const stats = computeBriefStats(requirements, checklist);
      const now = new Date().toISOString();

      this.saveBrief(
        {
          id: randomUUID(),
          title: sample.title,
          clientName: sample.clientName,
          originalMessage: sample.originalMessage,
          analysisSource: 'deterministic_fallback',
          analysisModel: 'Sample Demo Seed',
          analysisNotice:
            'Preloaded sample brief created using the deterministic verifier so you can inspect evidence highlighting right away.',
          requirements,
          questions,
          checklist,
          briefSections,
          securityNotice,
          stats,
          createdAt: now,
          updatedAt: now,
        },
        'Seeded demo brief'
      );
    }

    this.db
      .prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)')
      .run('seeded_v1', new Date().toISOString());
  }

  private rowToBrief(row: Record<string, unknown>): BriefRecord {
    const requirements = JSON.parse(String(row.requirements_json));
    const questions = JSON.parse(String(row.questions_json));
    const checklist = JSON.parse(String(row.checklist_json));
    const briefSections = JSON.parse(String(row.brief_sections_json));
    const securityNotice = JSON.parse(String(row.security_notice_json));
    const followUpReplies = row.follow_ups_json ? JSON.parse(String(row.follow_ups_json)) : [];
    const originalMessage = String(row.original_message);
    const fullThreadText = [
      originalMessage,
      ...followUpReplies.map((f: { message: string }) => f.message),
    ].join('\n\n');

    return {
      id: String(row.id),
      title: String(row.title),
      clientName: String(row.client_name),
      originalMessage,
      analysisSource: row.analysis_source as BriefRecord['analysisSource'],
      analysisModel: String(row.analysis_model),
      analysisNotice: String(row.analysis_notice),
      requirements,
      questions,
      checklist,
      briefSections,
      securityNotice,
      followUpReplies,
      contradictions: detectContradictions(fullThreadText),
      stats: computeBriefStats(requirements, checklist),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  public logActivity(briefId: string | null, briefTitle: string, action: string, detail: string): void {
    this.db
      .prepare(
        'INSERT INTO activity_log (id, brief_id, brief_title, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(randomUUID(), briefId, briefTitle, action, detail, new Date().toISOString());
  }

  public listBriefs(): BriefRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM briefs ORDER BY updated_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToBrief(r));
  }

  public getBrief(id: string): BriefRecord | null {
    const row = this.db
      .prepare('SELECT * FROM briefs WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.rowToBrief(row) : null;
  }

  public saveBrief(brief: BriefRecord, actionLabel = 'Brief analyzed & saved'): BriefRecord {
    const stats = computeBriefStats(brief.requirements, brief.checklist);
    const saved: BriefRecord = { ...brief, stats };

    this.db
      .prepare(
        `INSERT INTO briefs (
          id, title, client_name, original_message,
          analysis_source, analysis_model, analysis_notice,
          requirements_json, questions_json, checklist_json,
          brief_sections_json, security_notice_json,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        saved.id,
        saved.title,
        saved.clientName,
        saved.originalMessage,
        saved.analysisSource,
        saved.analysisModel,
        saved.analysisNotice,
        JSON.stringify(saved.requirements),
        JSON.stringify(saved.questions),
        JSON.stringify(saved.checklist),
        JSON.stringify(saved.briefSections),
        JSON.stringify(saved.securityNotice),
        saved.createdAt,
        saved.updatedAt
      );

    this.logActivity(
      saved.id,
      saved.title,
      actionLabel,
      `${stats.confirmed} confirmed · ${stats.unclear} unclear · ${stats.missing} missing`
    );

    return saved;
  }

  public updateBrief(
    id: string,
    updates: Partial<BriefRecord>,
    activityLabel?: string
  ): BriefRecord | null {
    const existing = this.getBrief(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const requirements = updates.requirements ?? existing.requirements;
    const questions = updates.questions ?? existing.questions;
    const checklist = updates.checklist ?? existing.checklist;
    const briefSections = updates.briefSections ?? existing.briefSections;
    const title = (updates.title ?? existing.title).trim() || existing.title;
    const clientName = (updates.clientName ?? existing.clientName).trim() || existing.clientName;
    const followUpReplies = updates.followUpReplies ?? existing.followUpReplies ?? [];
    const securityNotice = updates.securityNotice ?? existing.securityNotice;
    const fullThreadText = [
      existing.originalMessage,
      ...followUpReplies.map((f) => f.message),
    ].join('\n\n');
    const contradictions = detectContradictions(fullThreadText);

    this.db
      .prepare(
        `UPDATE briefs SET
          title = ?,
          client_name = ?,
          requirements_json = ?,
          questions_json = ?,
          checklist_json = ?,
          brief_sections_json = ?,
          security_notice_json = ?,
          follow_ups_json = ?,
          updated_at = ?
        WHERE id = ?`
      )
      .run(
        title,
        clientName,
        JSON.stringify(requirements),
        JSON.stringify(questions),
        JSON.stringify(checklist),
        JSON.stringify(briefSections),
        JSON.stringify(securityNotice),
        JSON.stringify(followUpReplies),
        now,
        id
      );

    const updated: BriefRecord = {
      ...existing,
      title,
      clientName,
      requirements,
      questions,
      checklist,
      briefSections,
      securityNotice,
      followUpReplies,
      contradictions,
      stats: computeBriefStats(requirements, checklist),
      updatedAt: now,
    };

    const actionLabel =
      activityLabel ?? (title !== existing.title ? 'Brief renamed' : 'Brief updated');
    this.logActivity(
      id,
      title,
      actionLabel,
      `${updated.stats.confirmed} confirmed · ${contradictions.length} conflict(s)`
    );

    return updated;
  }

  public deleteBrief(id: string): boolean {
    const existing = this.getBrief(id);
    if (!existing) return false;
    this.db.prepare('DELETE FROM briefs WHERE id = ?').run(id);
    this.logActivity(null, existing.title, 'Brief deleted', 'Removed from saved projects');
    return true;
  }

  public listRecentActivity(limit = 12): ActivityItem[] {
    const rows = this.db
      .prepare('SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      briefId: r.brief_id ? String(r.brief_id) : null,
      briefTitle: String(r.brief_title),
      action: String(r.action),
      detail: String(r.detail),
      createdAt: String(r.created_at),
    }));
  }

  public close(): void {
    this.db.close();
  }
}
