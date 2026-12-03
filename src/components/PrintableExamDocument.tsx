import React from 'react';
import { ExamSet, Subject } from '../types';

export type PrintTargetMode =
  | { kind: 'set_paper'; setIndex: number }
  | { kind: 'set_key'; setIndex: number }
  | { kind: 'all_package' };

interface PrintableExamDocumentProps {
  title: string;
  session: string;
  subjectIds: string[];
  subjects: Subject[];
  sets: ExamSet[];
  mode: PrintTargetMode;
}

export const PrintableExamDocument: React.FC<PrintableExamDocumentProps> = ({
  title,
  session,
  subjectIds,
  subjects,
  sets,
  mode,
}) => {
  const subjectNames = subjects
    .filter((s) => subjectIds.includes(s.id))
    .map((s) => s.name)
    .join(', ');

  const renderPaper = (examSet: ExamSet, addPageBreak: boolean) => (
    <div key={`paper-${examSet.setLabel}`} className={addPageBreak ? 'print-page-break' : ''}>
      <div className="border-b-2 border-slate-900 pb-4 mb-6 text-center">
        <p className="text-xs font-semibold tracking-wider text-slate-700">
          BANGLADESH COLLEGE OF PHYSICIANS AND SURGEONS (BCPS)
        </p>
        <h1 className="text-xl font-bold text-slate-950 mt-1">{title}</h1>
        <p className="text-xs text-slate-700 mt-1">
          Session: {session} · Subject(s): {subjectNames || 'All Subjects'} · Total Questions:{' '}
          {examSet.questions.length}
        </p>
        <div className="inline-block mt-2.5 px-4 py-1 border border-slate-900 text-xs font-bold tracking-wide text-slate-950">
          QUESTION PAPER — {examSet.setLabel.toUpperCase()}
        </div>
      </div>

      <div className="space-y-5">
        {examSet.questions.map((q) => (
          <div key={`${examSet.setLabel}-${q.questionId}`} className="print-avoid-break">
            <p className="text-sm font-semibold text-slate-950 leading-relaxed">
              <span className="font-mono mr-1.5">{q.number}.</span>
              {q.stem}{' '}
              <span className="text-xs font-normal text-slate-600 ml-1">[{q.typeCode}]</span>
            </p>
            {q.options.length > 0 ? (
              <ul className="mt-2 ml-6 space-y-1 text-sm text-slate-900">
                {q.options.map((opt) => (
                  <li key={opt.originalOptionId} className="leading-snug">
                    <span className="font-semibold font-mono mr-2">{opt.letter})</span>
                    {opt.text}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-3 ml-6 h-16 border-b border-dashed border-slate-400" />
            )}
          </div>
        ))}
      </div>

      <div className="mt-10 pt-3 border-t border-slate-300 text-center text-[11px] text-slate-600">
        Confidential Examination Document — BCPS Question Bank & Exam Management System — {examSet.setLabel}
      </div>
    </div>
  );

  const renderKey = (examSet: ExamSet, addPageBreak: boolean) => (
    <div key={`key-${examSet.setLabel}`} className={addPageBreak ? 'print-page-break' : ''}>
      <div className="border-b-2 border-slate-900 pb-4 mb-6 text-center">
        <p className="text-xs font-semibold tracking-wider text-slate-700">
          BANGLADESH COLLEGE OF PHYSICIANS AND SURGEONS (BCPS)
        </p>
        <h1 className="text-xl font-bold text-slate-950 mt-1">{title} — Official Answer Key</h1>
        <p className="text-xs text-slate-700 mt-1">
          Session: {session} · Subject(s): {subjectNames || 'All Subjects'} · Total Items:{' '}
          {examSet.answerKey.length}
        </p>
        <div className="inline-block mt-2.5 px-4 py-1 border border-slate-900 text-xs font-bold tracking-wide text-slate-950">
          ANSWER SHEET — {examSet.setLabel.toUpperCase()}
        </div>
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-400 px-3 py-2 text-left font-semibold w-16">Q. No</th>
            <th className="border border-slate-400 px-3 py-2 text-left font-semibold w-32">Bank Code</th>
            <th className="border border-slate-400 px-3 py-2 text-left font-semibold w-20">Type</th>
            <th className="border border-slate-400 px-3 py-2 text-left font-semibold">
              Verified Correct Answer ({examSet.setLabel} Shuffled Mapping)
            </th>
          </tr>
        </thead>
        <tbody>
          {examSet.answerKey.map((entry) => (
            <tr key={`${examSet.setLabel}-k-${entry.number}`}>
              <td className="border border-slate-300 px-3 py-1.5 font-mono font-semibold">
                Q{entry.number}
              </td>
              <td className="border border-slate-300 px-3 py-1.5 font-mono text-slate-700">
                {entry.originalCode}
              </td>
              <td className="border border-slate-300 px-3 py-1.5">{entry.typeCode}</td>
              <td className="border border-slate-300 px-3 py-1.5 font-mono font-semibold text-slate-950">
                {entry.correctSummary}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-10 pt-3 border-t border-slate-300 text-center text-[11px] text-slate-600">
        Strictly Confidential — Official Moderator Answer Key — {examSet.setLabel}
      </div>
    </div>
  );

  if (sets.length === 0) return null;

  return (
    <div className="print-only bg-white text-black">
      {mode.kind === 'set_paper' && sets[mode.setIndex] && renderPaper(sets[mode.setIndex], false)}
      {mode.kind === 'set_key' && sets[mode.setIndex] && renderKey(sets[mode.setIndex], false)}
      {mode.kind === 'all_package' &&
        sets.map((examSet, idx) => (
          <React.Fragment key={`pkg-${examSet.setLabel}`}>
            {renderPaper(examSet, idx > 0)}
            {renderKey(examSet, true)}
          </React.Fragment>
        ))}
    </div>
  );
};
