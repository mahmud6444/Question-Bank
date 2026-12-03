import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Download,
  FileText,
  Printer,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ExamRecord } from '../types';
import {
  exportAllSetsMasterDoc,
  exportSetAnswerKeyDoc,
  exportSetQuestionPaperDoc,
} from '../utils/exportDoc';
import { PrintableExamDocument, PrintTargetMode } from './PrintableExamDocument';

export const ExamArchiveView: React.FC = () => {
  const { state, allowedSubjects, scopedArchives, logAction } = useApp();

  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [sessionFilter, setSessionFilter] = useState('ALL');
  const [selectedExamId, setSelectedExamId] = useState<string | null>(
    scopedArchives[0]?.id ?? null
  );
  const [activeSetIdx, setActiveSetIdx] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'paper' | 'key'>('paper');
  const [printMode, setPrintMode] = useState<PrintTargetMode>({ kind: 'all_package' });

  const uniqueSessions = useMemo(() => {
    const set = new Set(scopedArchives.map((a) => a.session));
    return Array.from(set);
  }, [scopedArchives]);

  const filteredArchives = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedArchives.filter((ex) => {
      if (subjectFilter !== 'ALL' && !ex.subjectIds.includes(subjectFilter)) return false;
      if (sessionFilter !== 'ALL' && ex.session !== sessionFilter) return false;
      if (q && !ex.title.toLowerCase().includes(q) && !ex.session.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [scopedArchives, search, subjectFilter, sessionFilter]);

  const selectedExam: ExamRecord | null = useMemo(() => {
    return (
      filteredArchives.find((e) => e.id === selectedExamId) ??
      filteredArchives[0] ??
      null
    );
  }, [filteredArchives, selectedExamId]);

  const activeSet = selectedExam?.sets[activeSetIdx] ?? selectedExam?.sets[0] ?? null;

  const getSubjectNames = (ids: string[]) =>
    state.subjects
      .filter((s) => ids.includes(s.id))
      .map((s) => s.name)
      .join(', ');

  const triggerPrint = (mode: PrintTargetMode, desc: string) => {
    if (!selectedExam) return;
    setPrintMode(mode);
    logAction('EXAM_EXPORTED', `Re-printed ${desc} from archive: "${selectedExam.title}" (${selectedExam.session}).`);
    setTimeout(() => window.print(), 80);
  };

  return (
    <>
      <div className="no-print space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">Exam Archive</h1>
          <p className="text-sm text-slate-600 mt-1">
            Permanent record of finalized examinations, generated sets, verified answer keys, and instant Word/PDF re-exports.
          </p>
        </div>

        {/* Filters */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exam title or session..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
          >
            <option value="ALL">All Authorized Subjects</option>
            {allowedSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
          >
            <option value="ALL">All Sessions / Years</option>
            {uniqueSessions.map((sess) => (
              <option key={sess} value={sess}>
                {sess}
              </option>
            ))}
          </select>
        </div>

        {filteredArchives.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <Archive className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="text-base font-semibold text-slate-900 mt-3">No Archived Exams Found</h2>
            <p className="text-sm text-slate-500 mt-1">
              Finalize an exam inside the Exam Builder Wizard to store it permanently here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Left Archive List */}
            <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden h-fit">
              {filteredArchives.map((ex) => {
                const active = selectedExam?.id === ex.id;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      setSelectedExamId(ex.id);
                      setActiveSetIdx(0);
                    }}
                    className={`w-full text-left p-4 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                      active ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-950 truncate">
                        {ex.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                        {ex.session} · {ex.selectedQuestionIds.length} Qs · {ex.sets.length} sets
                      </div>
                      <div className="text-xs text-slate-500 mt-1 truncate">
                        {getSubjectNames(ex.subjectIds)}
                      </div>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 mt-1 ${
                        active ? 'text-indigo-800' : 'text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Right Exam Inspector */}
            {selectedExam && activeSet && (
              <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {selectedExam.session} · Archived {new Date(selectedExam.createdAt).toLocaleDateString()} · By {selectedExam.createdByName}
                    </div>
                    <h2 className="text-lg font-bold text-slate-950 mt-0.5">
                      {selectedExam.title}
                    </h2>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Subjects: {getSubjectNames(selectedExam.subjectIds)} · Total Questions: {selectedExam.selectedQuestionIds.length}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        exportAllSetsMasterDoc(
                          selectedExam.title,
                          selectedExam.session,
                          selectedExam.subjectIds,
                          state.subjects,
                          selectedExam.sets
                        );
                        logAction('EXAM_EXPORTED', `Re-exported full Word package for "${selectedExam.title}" (${selectedExam.session}).`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      All Sets (.doc)
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerPrint({ kind: 'all_package' }, 'Full Exam Package')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print All / PDF
                    </button>
                  </div>
                </div>

                {/* Set Selector & View Switcher */}
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedExam.sets.map((s, idx) => (
                      <button
                        key={s.setLabel}
                        type="button"
                        onClick={() => setActiveSetIdx(idx)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          activeSetIdx === idx
                            ? 'bg-indigo-900 text-white'
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {s.setLabel}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex p-0.5 bg-slate-200/70 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setViewMode('paper')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          viewMode === 'paper'
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Question Paper
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('key')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          viewMode === 'key'
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Answer Key
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (viewMode === 'paper') {
                          exportSetQuestionPaperDoc(
                            selectedExam.title,
                            selectedExam.session,
                            selectedExam.subjectIds,
                            state.subjects,
                            activeSet
                          );
                        } else {
                          exportSetAnswerKeyDoc(
                            selectedExam.title,
                            selectedExam.session,
                            selectedExam.subjectIds,
                            state.subjects,
                            activeSet
                          );
                        }
                        logAction(
                          'EXAM_EXPORTED',
                          `Re-exported ${activeSet.setLabel} ${viewMode === 'paper' ? 'Paper' : 'Answer Key'} (.doc) for "${selectedExam.title}".`
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Export {activeSet.setLabel} (.doc)
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        triggerPrint(
                          viewMode === 'paper'
                            ? { kind: 'set_paper', setIndex: activeSetIdx }
                            : { kind: 'set_key', setIndex: activeSetIdx },
                          `${activeSet.setLabel} ${viewMode === 'paper' ? 'Paper' : 'Answer Key'}`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print
                    </button>
                  </div>
                </div>

                {/* Body Content */}
                <div className="p-6">
                  {viewMode === 'paper' ? (
                    <div className="space-y-5">
                      {activeSet.questions.map((q) => (
                        <div
                          key={`arc-q-${q.questionId}`}
                          className="pb-4 border-b border-slate-100 last:border-b-0 last:pb-0"
                        >
                          <div className="text-xs font-mono text-slate-500 mb-1">
                            Q{q.number} · {q.originalCode} · {q.typeCode}
                          </div>
                          <p className="text-sm font-medium text-slate-950 leading-relaxed">
                            {q.stem}
                          </p>
                          {q.options.length > 0 && (
                            <ul className="mt-2 ml-4 space-y-1 text-xs text-slate-700">
                              {q.options.map((opt) => (
                                <li key={opt.originalOptionId}>
                                  <strong className="font-mono mr-1.5">{opt.letter})</strong>
                                  {opt.text}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200 text-slate-600 font-semibold">
                          <th className="px-3 py-2.5 text-left w-16">Q. No</th>
                          <th className="px-3 py-2.5 text-left w-32">Bank Code</th>
                          <th className="px-3 py-2.5 text-left w-20">Type</th>
                          <th className="px-3 py-2.5 text-left">
                            Verified Correct Answer ({activeSet.setLabel})
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeSet.answerKey.map((k) => (
                          <tr key={`arc-k-${k.number}`}>
                            <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">
                              Q{k.number}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-slate-600">
                              {k.originalCode}
                            </td>
                            <td className="px-3 py-2.5 text-slate-700">{k.typeCode}</td>
                            <td className="px-3 py-2.5 font-mono font-semibold text-emerald-800">
                              {k.correctSummary}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {selectedExam && (
        <PrintableExamDocument
          title={selectedExam.title}
          session={selectedExam.session}
          subjectIds={selectedExam.subjectIds}
          subjects={state.subjects}
          sets={selectedExam.sets}
          mode={printMode}
        />
      )}
    </>
  );
};
