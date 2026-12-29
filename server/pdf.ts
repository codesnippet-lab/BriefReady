import PDFDocument from 'pdfkit';
import type { BriefRecord } from '../src/types/brief.ts';

function safeText(value: string | undefined | null): string {
  return (value ?? '').replace(/\r\n/g, '\n').trim() || 'To be confirmed';
}

export function generateBriefPdfBuffer(brief: BriefRecord): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `BriefReady — ${brief.title}`,
        Author: 'BriefReady by Team DoomHackers',
        Subject: 'Evidence-Backed Project Brief',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // Header band
    doc.fillColor('#0F172A').fontSize(10).font('Helvetica-Bold').text('BRIEFREADY  ·  EVIDENCE-BACKED PROJECT BRIEF', {
      characterSpacing: 0.8,
    });
    doc.moveDown(0.35);
    doc.fillColor('#0F172A').fontSize(22).font('Helvetica-Bold').text(brief.title);
    doc.moveDown(0.2);
    doc
      .fillColor('#475569')
      .fontSize(10)
      .font('Helvetica')
      .text(
        `Client: ${brief.clientName}   |   Updated: ${new Date(brief.updatedAt).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })}   |   Analysis: ${brief.analysisSource === 'gemini_ai' ? `Gemini AI (${brief.analysisModel})` : 'Deterministic Fallback'}`
      );

    doc.moveDown(0.6);
    doc
      .moveTo(doc.page.margins.left, doc.y)
      .lineTo(doc.page.margins.left + pageWidth, doc.y)
      .strokeColor('#CBD5E1')
      .lineWidth(1)
      .stroke();
    doc.moveDown(0.8);

    // Summary strip
    const stripY = doc.y;
    const colW = pageWidth / 4;
    const summaryCells = [
      { label: 'CONFIRMED', val: String(brief.stats.confirmed), color: '#15803D' },
      { label: 'UNCLEAR', val: String(brief.stats.unclear), color: '#B45309' },
      { label: 'MISSING', val: String(brief.stats.missing), color: '#B91C1C' },
      {
        label: 'CHECKLIST',
        val: `${brief.stats.checklistCompleted}/${brief.stats.checklistTotal}`,
        color: '#1D4ED8',
      },
    ];

    summaryCells.forEach((cell, idx) => {
      const x = doc.page.margins.left + idx * colW;
      doc.fillColor('#64748B').fontSize(8).font('Helvetica-Bold').text(cell.label, x, stripY, {
        width: colW - 8,
      });
      doc.fillColor(cell.color).fontSize(18).font('Helvetica-Bold').text(cell.val, x, stripY + 12, {
        width: colW - 8,
      });
    });

    doc.y = stripY + 42;
    doc.moveDown(0.4);

    const sectionHeading = (label: string) => {
      if (doc.y > doc.page.height - 120) {
        doc.addPage();
      }
      doc.moveDown(0.5);
      doc.fillColor('#1E293B').fontSize(12).font('Helvetica-Bold').text(label);
      doc
        .moveTo(doc.page.margins.left, doc.y + 2)
        .lineTo(doc.page.margins.left + pageWidth, doc.y + 2)
        .strokeColor('#E2E8F0')
        .lineWidth(0.75)
        .stroke();
      doc.moveDown(0.45);
    };

    // 1. Project Overview & Objectives
    sectionHeading('1. Project Overview & Objectives');
    doc.fillColor('#334155').fontSize(10).font('Helvetica').text(safeText(brief.briefSections.projectOverview));
    doc.moveDown(0.4);
    doc.fillColor('#0F172A').fontSize(10).font('Helvetica-Bold').text('Objectives');
    doc.fillColor('#334155').fontSize(10).font('Helvetica').text(safeText(brief.briefSections.projectObjectives));

    // 2. Original Client Message
    sectionHeading('2. Original Client Message (Verbatim)');
    doc
      .fillColor('#334155')
      .fontSize(9.5)
      .font('Courier')
      .text(safeText(brief.originalMessage), {
        lineGap: 2,
      });

    // 3. Requirement Evidence Ledger
    sectionHeading('3. Extracted Requirements & Evidence');

    const statusOrder: Array<{ status: 'CONFIRMED' | 'UNCLEAR' | 'MISSING'; label: string; color: string }> = [
      { status: 'CONFIRMED', label: 'CONFIRMED', color: '#15803D' },
      { status: 'UNCLEAR', label: 'UNCLEAR', color: '#B45309' },
      { status: 'MISSING', label: 'MISSING', color: '#B91C1C' },
    ];

    for (const group of statusOrder) {
      const items = brief.requirements.filter((r) => r.status === group.status);
      if (items.length === 0) continue;

      if (doc.y > doc.page.height - 100) doc.addPage();
      doc.moveDown(0.25);
      doc.fillColor(group.color).fontSize(9.5).font('Helvetica-Bold').text(`${group.label} (${items.length})`);
      doc.moveDown(0.2);

      for (const req of items) {
        if (doc.y > doc.page.height - 95) doc.addPage();
        doc
          .fillColor('#0F172A')
          .fontSize(10)
          .font('Helvetica-Bold')
          .text(`• ${req.title}  `, { continued: true })
          .fillColor('#64748B')
          .fontSize(8.5)
          .font('Helvetica')
          .text(`[${req.category}]`);

        doc
          .fillColor('#334155')
          .fontSize(9.5)
          .font('Helvetica')
          .text(safeText(req.description), { indent: 12 });

        if (req.sourceQuote) {
          doc
            .fillColor('#475569')
            .fontSize(8.5)
            .font('Helvetica-Oblique')
            .text(`Evidence: "${req.sourceQuote}"`, { indent: 12 });
        }
        if (req.status !== 'CONFIRMED' && req.clarificationQuestion) {
          doc
            .fillColor('#1D4ED8')
            .fontSize(8.5)
            .font('Helvetica')
            .text(`Question: ${req.clarificationQuestion}`, { indent: 12 });
        }
        doc.moveDown(0.3);
      }
    }

    // 4. Key Brief Details
    sectionHeading('4. Delivery, Content & Acceptance Summary');
    const detailPairs: Array<[string, string]> = [
      ['Deadline Information', safeText(brief.briefSections.deadlineInformation)],
      ['Content Responsibilities', safeText(brief.briefSections.contentResponsibilities)],
      ['Acceptance Criteria', safeText(brief.briefSections.acceptanceCriteria)],
      ['Design Requirements', brief.briefSections.designRequirements.join('; ') || 'To be confirmed'],
      ['Functional Requirements', brief.briefSections.functionalRequirements.join('; ') || 'To be confirmed'],
    ];
    for (const [k, v] of detailPairs) {
      if (doc.y > doc.page.height - 80) doc.addPage();
      doc.fillColor('#0F172A').fontSize(9.5).font('Helvetica-Bold').text(`${k}: `, { continued: true });
      doc.fillColor('#334155').fontSize(9.5).font('Helvetica').text(v);
      doc.moveDown(0.2);
    }

    // 5. Deliverables Checklist
    sectionHeading(
      `5. Deliverables Checklist (${brief.stats.checklistCompleted}/${brief.stats.checklistTotal} Complete)`
    );
    for (const item of brief.checklist) {
      if (doc.y > doc.page.height - 70) doc.addPage();
      const mark = item.completed ? '[x]' : '[ ]';
      doc
        .fillColor(item.completed ? '#15803D' : '#334155')
        .fontSize(9.5)
        .font('Courier')
        .text(`${mark} `, { continued: true })
        .font('Helvetica')
        .fillColor('#1E293B')
        .text(`${item.label} `, { continued: true })
        .fontSize(8.5)
        .fillColor('#64748B')
        .text(`(${item.category})`);
    }

    // 6. Prioritised Client Questions
    if (brief.questions.length > 0) {
      sectionHeading('6. Prioritised Client Clarification Questions');
      brief.questions.forEach((q, idx) => {
        if (doc.y > doc.page.height - 80) doc.addPage();
        doc
          .fillColor('#0F172A')
          .fontSize(9.5)
          .font('Helvetica-Bold')
          .text(`${idx + 1}. [${q.priority}] ${q.topic}: `, { continued: true })
          .font('Helvetica')
          .fillColor('#334155')
          .text(q.question);
        doc.moveDown(0.22);
      });
    }

    // Footer
    doc.moveDown(1);
    doc
      .fillColor('#64748B')
      .fontSize(8)
      .font('Helvetica')
      .text(
        'Generated by BriefReady (Team DoomHackers · HackTheFuture 2026). Philosophy: "Proof over polish. No quote from the client, no Confirmed label."',
        { align: 'center' }
      );

    doc.end();
  });
}
