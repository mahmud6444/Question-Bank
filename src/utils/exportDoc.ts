import { ExamSet, Subject } from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob(['\ufeff', content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildWordWrapper(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 20mm 18mm 20mm 18mm; }
    body { font-family: "Calibri", "Arial", sans-serif; font-size: 11pt; color: #111827; line-height: 1.45; }
    .header { text-align: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 18px; }
    .institution { font-size: 14pt; font-weight: bold; color: #1e3a8a; letter-spacing: 0.4px; }
    .exam-title { font-size: 12.5pt; font-weight: bold; margin-top: 4px; color: #0f172a; }
    .meta-row { font-size: 10pt; color: #334155; margin-top: 4px; }
    .set-banner { display: inline-block; margin-top: 8px; padding: 3px 14px; border: 1.5px solid #1e3a8a; font-weight: bold; font-size: 11pt; color: #1e3a8a; }
    .q-block { margin-bottom: 14px; page-break-inside: avoid; }
    .q-stem { font-weight: 600; margin-bottom: 5px; }
    .q-type { font-size: 9pt; color: #475569; font-weight: normal; }
    .opt-list { margin: 2px 0 0 22px; padding: 0; list-style-type: none; }
    .opt-item { margin-bottom: 3px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-size: 10pt; }
    th { background-color: #f1f5f9; font-weight: bold; color: #0f172a; }
    .page-break { page-break-before: always; }
    .footer-note { margin-top: 24px; font-size: 9pt; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 6px; text-align: center; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function renderQuestionPaperHtml(
  examTitle: string,
  session: string,
  subjectNames: string,
  examSet: ExamSet
): string {
  const questionsHtml = examSet.questions
    .map((q) => {
      const optionsHtml =
        q.options.length > 0
          ? `<ul class="opt-list">${q.options
              .map(
                (opt) =>
                  `<li class="opt-item"><strong>${escapeHtml(opt.letter)})</strong> ${escapeHtml(opt.text)}</li>`
              )
              .join('')}</ul>`
          : `<div style="margin:8px 0 0 22px; color:#64748b; font-style:italic;">[Written Response Space]</div>`;

      return `<div class="q-block">
        <div class="q-stem">${q.number}. ${escapeHtml(q.stem)} <span class="q-type">[${escapeHtml(q.typeCode)}]</span></div>
        ${optionsHtml}
      </div>`;
    })
    .join('\n');

  return `
    <div class="header">
      <div class="institution">BANGLADESH COLLEGE OF PHYSICIANS AND SURGEONS (BCPS)</div>
      <div class="exam-title">${escapeHtml(examTitle)}</div>
      <div class="meta-row">Session: ${escapeHtml(session)} &nbsp;|&nbsp; Subject(s): ${escapeHtml(subjectNames)} &nbsp;|&nbsp; Total Questions: ${examSet.questions.length}</div>
      <div class="set-banner">QUESTION PAPER — ${escapeHtml(examSet.setLabel.toUpperCase())}</div>
    </div>
    ${questionsHtml}
    <div class="footer-note">Confidential Examination Material — BCPS Question Bank &amp; Exam Management System — ${escapeHtml(examSet.setLabel)}</div>
  `;
}

function renderAnswerSheetHtml(
  examTitle: string,
  session: string,
  subjectNames: string,
  examSet: ExamSet
): string {
  const rowsHtml = examSet.answerKey
    .map(
      (entry) => `
      <tr>
        <td style="width:60px; font-weight:bold;">Q${entry.number}</td>
        <td style="width:110px; font-family:Consolas,monospace;">${escapeHtml(entry.originalCode)}</td>
        <td style="width:70px;">${escapeHtml(entry.typeCode)}</td>
        <td style="font-family:Consolas,monospace; font-weight:bold;">${escapeHtml(entry.correctSummary)}</td>
      </tr>`
    )
    .join('\n');

  return `
    <div class="header">
      <div class="institution">BANGLADESH COLLEGE OF PHYSICIANS AND SURGEONS (BCPS)</div>
      <div class="exam-title">${escapeHtml(examTitle)} — OFFICIAL ANSWER KEY</div>
      <div class="meta-row">Session: ${escapeHtml(session)} &nbsp;|&nbsp; Subject(s): ${escapeHtml(subjectNames)} &nbsp;|&nbsp; Total Questions: ${examSet.answerKey.length}</div>
      <div class="set-banner">ANSWER SHEET — ${escapeHtml(examSet.setLabel.toUpperCase())}</div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Q. No</th>
          <th>Bank Code</th>
          <th>Type</th>
          <th>Verified Correct Answer (Mapped to ${escapeHtml(examSet.setLabel)} Options)</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    <div class="footer-note">Strictly Confidential — Official Moderator Answer Key — ${escapeHtml(examSet.setLabel)}</div>
  `;
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function exportSetQuestionPaperDoc(
  examTitle: string,
  session: string,
  subjectIds: string[],
  subjects: Subject[],
  examSet: ExamSet
) {
  const subjectNames = subjects
    .filter((s) => subjectIds.includes(s.id))
    .map((s) => s.name)
    .join(', ');
  const html = buildWordWrapper(
    `${examTitle} - ${examSet.setLabel}`,
    renderQuestionPaperHtml(examTitle, session, subjectNames || 'All Subjects', examSet)
  );
  const fileName = `${slugify(examTitle)}_${slugify(session)}_${slugify(examSet.setLabel)}_QuestionPaper.doc`;
  downloadBlob(html, fileName, 'application/msword');
}

export function exportSetAnswerKeyDoc(
  examTitle: string,
  session: string,
  subjectIds: string[],
  subjects: Subject[],
  examSet: ExamSet
) {
  const subjectNames = subjects
    .filter((s) => subjectIds.includes(s.id))
    .map((s) => s.name)
    .join(', ');
  const html = buildWordWrapper(
    `${examTitle} - ${examSet.setLabel} Answer Key`,
    renderAnswerSheetHtml(examTitle, session, subjectNames || 'All Subjects', examSet)
  );
  const fileName = `${slugify(examTitle)}_${slugify(session)}_${slugify(examSet.setLabel)}_AnswerKey.doc`;
  downloadBlob(html, fileName, 'application/msword');
}

export function exportAllSetsMasterDoc(
  examTitle: string,
  session: string,
  subjectIds: string[],
  subjects: Subject[],
  sets: ExamSet[]
) {
  const subjectNames = subjects
    .filter((s) => subjectIds.includes(s.id))
    .map((s) => s.name)
    .join(', ');

  const sections: string[] = [];
  sets.forEach((set, idx) => {
    sections.push(
      `${idx > 0 ? '<div class="page-break"></div>' : ''}${renderQuestionPaperHtml(
        examTitle,
        session,
        subjectNames || 'All Subjects',
        set
      )}`
    );
    sections.push(
      `<div class="page-break"></div>${renderAnswerSheetHtml(
        examTitle,
        session,
        subjectNames || 'All Subjects',
        set
      )}`
    );
  });

  const html = buildWordWrapper(`${examTitle} - Complete Exam Package`, sections.join('\n'));
  const fileName = `${slugify(examTitle)}_${slugify(session)}_Complete_Package.doc`;
  downloadBlob(html, fileName, 'application/msword');
}

export function downloadTextFile(content: string, filename: string, mimeType = 'text/plain;charset=utf-8') {
  downloadBlob(content, filename, mimeType);
}
