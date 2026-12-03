import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Shuffle,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ExamRecord, ExamSet, Question } from '../types';
import { generateDoubleShuffledSets, verifySetIntegrity } from '../utils/shuffle';
import {
  exportAllSetsMasterDoc,
  exportSetAnswerKeyDoc,
  exportSetQuestionPaperDoc,
} from '../utils/exportDoc';
import { PrintableExamDocument, PrintTargetMode } from './PrintableExamDocument';

interface ExamBuilderWizardProps {
  onOpenArchive: () => void;
}

function getLatestUsageYear(usageHistory: string[]): number | null {
  let maxYear: number | null = null;
  for (const entry of usageHistory) {
    const matches = entry.match(/\b(20\d{2})\b/g);
    if (matches) {
      for (const m of matches) {
        const y = Number.parseInt(m, 10);
        if (maxYear === null || y > maxYear) maxYear = y;
      }
    }
  }
  return maxYear;
}

const STEPS = [
  { num: 1, label: 'Exam Configuration' },
  { num: 2, label: 'Browse & Select' },
  { num: 3, label: 'Generate & Scrutinize' },
  { num: 4, label: 'Export & Archive' },
] as const;

export const ExamBuilderWizard: React.FC<ExamBuilderWizardProps> = ({ onOpenArchive }) => {
  const { state, allowedSubjects, scopedQuestions, finalizeExam, logAction } = useApp();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Configuration State
  const [title, setTitle] = useState('FCPS Part 1 Written Examination');
  const [session, setSession] = useState('Jan 2027');
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>(() =>
    allowedSubjects.map((s) => s.id)
  );
  const [totalQuota, setTotalQuota] = useState<number>(() =>
    Math.min(6, Math.max(2, scopedQuestions.length))
  );
  const [typeQuotas, setTypeQuotas] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    const target = Math.min(6, Math.max(2, scopedQuestions.length));
    const sba = Math.ceil(target / 2);
    const mtf = target - sba;
    state.questionTypes.forEach((qt) => {
      if (qt.code === 'SBA') init[qt.id] = sba;
      else if (qt.code === 'MTF') init[qt.id] = mtf;
      else init[qt.id] = 0;
    });
    return init;
  });

  // Sync allowed subjects when user role switches
  useEffect(() => {
    const allowedIds = allowedSubjects.map((s) => s.id);
    setSelectedSubjectIds(allowedIds);
    setSelectedQuestionIds([]);
    setGeneratedSets([]);
    setArchivedExam(null);
    setStep(1);
  }, [allowedSubjects]);

  // Step 2: Selection & Filters State
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('ALL');
  const [filterTopicId, setFilterTopicId] = useState('ALL');
  const [filterSubTopicId, setFilterSubTopicId] = useState('ALL');
  const [filterTypeId, setFilterTypeId] = useState('ALL');
  const [usageFilter, setUsageFilter] = useState<'ALL' | 'UNUSED' | 'NOT_2_YRS' | 'USED'>('ALL');
  const [minFI, setMinFI] = useState('0.00');
  const [minDI, setMinDI] = useState('0.00');
  const [minRho, setMinRho] = useState('0.00');
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);

  // Step 3: Set Generation & Scrutiny State
  const [setCount, setSetCount] = useState<number>(4);
  const [generatedSets, setGeneratedSets] = useState<ExamSet[]>([]);
  const [scrutinyTab, setScrutinyTab] = useState<string>('set-0');

  // Step 4: Print & Archive State
  const [printMode, setPrintMode] = useState<PrintTargetMode>({ kind: 'all_package' });
  const [archivedExam, setArchivedExam] = useState<ExamRecord | null>(null);
  const [exportToast, setExportToast] = useState<string | null>(null);

  // Eligible questions based on Step 1 chosen subjects
  const eligibleBank = useMemo(() => {
    const subjSet = new Set(selectedSubjectIds);
    return scopedQuestions.filter((q) => subjSet.has(q.subjectId));
  }, [scopedQuestions, selectedSubjectIds]);

  const availableByType = useMemo(() => {
    const counts: Record<string, number> = {};
    state.questionTypes.forEach((qt) => {
      counts[qt.id] = eligibleBank.filter((q) => q.typeId === qt.id).length;
    });
    return counts;
  }, [eligibleBank, state.questionTypes]);

  const sumTypeQuotas = useMemo(() => {
    return Object.values(typeQuotas).reduce((a, b) => a + (Number(b) || 0), 0);
  }, [typeQuotas]);

  const step1ValidationError = useMemo(() => {
    if (!title.trim()) return 'Enter an Exam Title.';
    if (!session.trim()) return 'Enter a Session / Year (e.g., Jan 2027).';
    if (selectedSubjectIds.length === 0) return 'Select at least one Subject.';
    if (totalQuota < 1) return 'Total Question Quota must be at least 1.';
    if (sumTypeQuotas !== totalQuota) {
      return `Question Type breakdown (${sumTypeQuotas}) must equal Total Quota (${totalQuota}).`;
    }
    for (const qt of state.questionTypes) {
      const req = typeQuotas[qt.id] ?? 0;
      const avail = availableByType[qt.id] ?? 0;
      if (req > avail) {
        return `Requested ${req} ${qt.code} questions, but only ${avail} available in selected subject(s).`;
      }
    }
    return null;
  }, [
    title,
    session,
    selectedSubjectIds,
    totalQuota,
    sumTypeQuotas,
    state.questionTypes,
    typeQuotas,
    availableByType,
  ]);

  const applyTotalPreset = (val: number) => {
    setTotalQuota(val);
    const sbaType = state.questionTypes.find((t) => t.code === 'SBA');
    const mtfType = state.questionTypes.find((t) => t.code === 'MTF');
    const next: Record<string, number> = {};
    state.questionTypes.forEach((t) => (next[t.id] = 0));

    if (sbaType && mtfType) {
      const sbaMax = availableByType[sbaType.id] ?? 0;
      const mtfMax = availableByType[mtfType.id] ?? 0;
      let sbaShare = Math.min(Math.ceil(val / 2), sbaMax);
      let mtfShare = Math.min(val - sbaShare, mtfMax);
      if (sbaShare + mtfShare < val) {
        // Fill remaining if possible, otherwise split evenly for user editing
        sbaShare = Math.ceil(val / 2);
        mtfShare = val - sbaShare;
      }
      next[sbaType.id] = sbaShare;
      next[mtfType.id] = mtfShare;
    } else if (state.questionTypes[0]) {
      next[state.questionTypes[0].id] = val;
    }
    setTypeQuotas(next);
  };

  const toggleSubjectSelection = (id: string) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  // Step 2: Live selection progress per question type
  const selectedQuestions = useMemo(() => {
    const idSet = new Set(selectedQuestionIds);
    return eligibleBank.filter((q) => idSet.has(q.id));
  }, [eligibleBank, selectedQuestionIds]);

  const selectedCountByType = useMemo(() => {
    const counts: Record<string, number> = {};
    state.questionTypes.forEach((qt) => {
      counts[qt.id] = selectedQuestions.filter((q) => q.typeId === qt.id).length;
    });
    return counts;
  }, [selectedQuestions, state.questionTypes]);

  const quotaComplete = useMemo(() => {
    if (selectedQuestions.length !== totalQuota) return false;
    return state.questionTypes.every(
      (qt) => (selectedCountByType[qt.id] ?? 0) === (typeQuotas[qt.id] ?? 0)
    );
  }, [selectedQuestions.length, totalQuota, state.questionTypes, selectedCountByType, typeQuotas]);

  const filterSubjectsList = useMemo(
    () => allowedSubjects.filter((s) => selectedSubjectIds.includes(s.id)),
    [allowedSubjects, selectedSubjectIds]
  );

  const filterTopicsList = useMemo(() => {
    if (filterSubjectId === 'ALL') {
      return filterSubjectsList.flatMap((s) => s.topics);
    }
    return filterSubjectsList.find((s) => s.id === filterSubjectId)?.topics ?? [];
  }, [filterSubjectsList, filterSubjectId]);

  const filterSubTopicsList = useMemo(() => {
    if (filterTopicId === 'ALL') {
      return filterTopicsList.flatMap((t) => t.subTopics);
    }
    return filterTopicsList.find((t) => t.id === filterTopicId)?.subTopics ?? [];
  }, [filterTopicsList, filterTopicId]);

  const filteredEligibleQuestions = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    const minFiNum = Number.parseFloat(minFI) || 0;
    const minDiNum = Number.parseFloat(minDI) || 0;
    const minRhoNum = Number.parseFloat(minRho) || 0;
    const currentYear = new Date().getFullYear();

    return eligibleBank.filter((q) => {
      if (filterSubjectId !== 'ALL' && q.subjectId !== filterSubjectId) return false;
      if (filterTopicId !== 'ALL' && q.topicId !== filterTopicId) return false;
      if (filterSubTopicId !== 'ALL' && q.subTopicId !== filterSubTopicId) return false;
      if (filterTypeId !== 'ALL' && q.typeId !== filterTypeId) return false;

      if (usageFilter === 'UNUSED' && q.usageHistory.length > 0) return false;
      if (usageFilter === 'USED' && q.usageHistory.length === 0) return false;
      if (usageFilter === 'NOT_2_YRS') {
        const latestYr = getLatestUsageYear(q.usageHistory);
        if (latestYr !== null && latestYr >= currentYear - 2) return false;
      }

      if (q.facilityIndex < minFiNum) return false;
      if (q.discriminationIndex < minDiNum) return false;
      if (q.rho < minRhoNum) return false;

      if (qLower) {
        const matchCode = q.code.toLowerCase().includes(qLower);
        const matchStem = q.stem.toLowerCase().includes(qLower);
        const matchKw = q.keywords.some((k) => k.toLowerCase().includes(qLower));
        if (!matchCode && !matchStem && !matchKw) return false;
      }

      return true;
    });
  }, [
    eligibleBank,
    search,
    filterSubjectId,
    filterTopicId,
    filterSubTopicId,
    filterTypeId,
    usageFilter,
    minFI,
    minDI,
    minRho,
  ]);

  const toggleSelectQuestion = (q: Question) => {
    setSelectedQuestionIds((prev) => {
      if (prev.includes(q.id)) {
        return prev.filter((id) => id !== q.id);
      }
      const targetForType = typeQuotas[q.typeId] ?? 0;
      const currentForType = selectedCountByType[q.typeId] ?? 0;
      if (currentForType >= targetForType) {
        return prev; // Strictly prevent exceeding type quota
      }
      return [...prev, q.id];
    });
  };

  const handleAutoFillRemaining = () => {
    const nextIds = new Set(selectedQuestionIds);
    // Prefer unused questions with highest discrimination index first
    const ranked = [...eligibleBank].sort((a, b) => {
      const aUnused = a.usageHistory.length === 0 ? 1 : 0;
      const bUnused = b.usageHistory.length === 0 ? 1 : 0;
      if (aUnused !== bUnused) return bUnused - aUnused;
      return b.discriminationIndex - a.discriminationIndex;
    });

    for (const qt of state.questionTypes) {
      const quota = typeQuotas[qt.id] ?? 0;
      let count = Array.from(nextIds).filter((id) => {
        const found = eligibleBank.find((q) => q.id === id);
        return found?.typeId === qt.id;
      }).length;

      for (const q of ranked) {
        if (count >= quota) break;
        if (q.typeId === qt.id && !nextIds.has(q.id)) {
          nextIds.add(q.id);
          count++;
        }
      }
    }
    setSelectedQuestionIds(Array.from(nextIds));
  };

  const handleProceedToStep2 = () => {
    if (step1ValidationError) return;
    // Prune any previously selected questions no longer in chosen subjects or exceeding new quotas
    const validIds = new Set(eligibleBank.map((q) => q.id));
    setSelectedQuestionIds((prev) => prev.filter((id) => validIds.has(id)));
    logAction(
      'EXAM_CREATED',
      `Configured draft exam "${title.trim()}" (${session.trim()}) with quota of ${totalQuota} questions.`
    );
    setStep(2);
  };

  const runDoubleShuffling = (count = setCount) => {
    const sets = generateDoubleShuffledSets(
      selectedQuestions,
      count,
      state.questionTypes,
      state.subjects
    );
    setGeneratedSets(sets);
    setScrutinyTab('set-0');
    logAction(
      'SETS_GENERATED',
      `Generated ${sets.length} double-shuffled exam sets (${sets.map((s) => s.setLabel).join(', ')}) for "${title.trim()}" (${session.trim()}).`
    );
  };

  const handleProceedToStep3 = () => {
    if (!quotaComplete) return;
    runDoubleShuffling(setCount);
    setStep(3);
  };

  const triggerPrint = (mode: PrintTargetMode, description: string) => {
    setPrintMode(mode);
    logAction('EXAM_EXPORTED', `Opened Print / PDF export for ${description} — "${title.trim()}" (${session.trim()}).`);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const handleWordExport = (action: 'paper' | 'key' | 'all', setIndex?: number) => {
    if (action === 'all') {
      exportAllSetsMasterDoc(title, session, selectedSubjectIds, state.subjects, generatedSets);
      logAction('EXAM_EXPORTED', `Exported Complete Word Package (.doc) for "${title.trim()}" (${generatedSets.length} sets).`);
      setExportToast('Downloaded Complete Exam Package (.doc)');
    } else if (action === 'paper' && setIndex !== undefined) {
      const target = generatedSets[setIndex];
      exportSetQuestionPaperDoc(title, session, selectedSubjectIds, state.subjects, target);
      logAction('EXAM_EXPORTED', `Exported ${target.setLabel} Question Paper (.doc) for "${title.trim()}".`);
      setExportToast(`Downloaded ${target.setLabel} Question Paper (.doc)`);
    } else if (action === 'key' && setIndex !== undefined) {
      const target = generatedSets[setIndex];
      exportSetAnswerKeyDoc(title, session, selectedSubjectIds, state.subjects, target);
      logAction('EXAM_EXPORTED', `Exported ${target.setLabel} Answer Key (.doc) for "${title.trim()}".`);
      setExportToast(`Downloaded ${target.setLabel} Answer Sheet (.doc)`);
    }
    setTimeout(() => setExportToast(null), 3500);
  };

  const handleFinalizeAndArchive = () => {
    if (archivedExam || generatedSets.length === 0) return;
    const saved = finalizeExam({
      title: title.trim(),
      session: session.trim(),
      subjectIds: selectedSubjectIds,
      totalQuota,
      typeQuotas,
      selectedQuestionIds: selectedQuestions.map((q) => q.id),
      sets: generatedSets,
    });
    setArchivedExam(saved);
  };

  const getQuestionMeta = (q: Question) => {
    const subj = state.subjects.find((s) => s.id === q.subjectId);
    const topic = subj?.topics.find((t) => t.id === q.topicId);
    const subTopic = topic?.subTopics.find((st) => st.id === q.subTopicId);
    const qType = state.questionTypes.find((qt) => qt.id === q.typeId);
    return {
      subjectName: subj?.name ?? '',
      topicName: topic?.name ?? '',
      subTopicName: subTopic?.name ?? '',
      typeCode: qType?.code ?? 'Q',
      answerMode: qType?.answerMode ?? 'single',
    };
  };

  return (
    <>
      <div className="no-print space-y-6">
        {/* Wizard Header & 4-Step Progress Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-950 tracking-tight">
                Exam Builder Wizard
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure quotas, select vetted questions, run double shuffling, scrutinize answer keys, and export.
              </p>
            </div>

            <nav aria-label="Wizard Steps" className="flex flex-wrap items-center gap-2">
              {STEPS.map((s) => {
                const isActive = step === s.num;
                const isDone = step > s.num || (s.num === 4 && archivedExam !== null);
                const canClick =
                  s.num === 1 ||
                  (s.num === 2 && !step1ValidationError) ||
                  (s.num === 3 && quotaComplete && generatedSets.length > 0) ||
                  (s.num === 4 && generatedSets.length > 0);
                return (
                  <button
                    key={s.num}
                    type="button"
                    disabled={!canClick}
                    onClick={() => canClick && setStep(s.num)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-indigo-900 text-white'
                        : isDone
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer'
                          : 'bg-slate-100 text-slate-500 disabled:opacity-50'
                    }`}
                  >
                    <span className="font-mono tabular-nums font-semibold">
                      {isDone && !isActive ? <Check className="w-3.5 h-3.5" /> : `${s.num}.`}
                    </span>
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* ===================== STEP 1: EXAM CONFIGURATION ===================== */}
        {step === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div>
                <h2 className="text-base font-semibold text-slate-950">
                  Step 1. Examination Parameters & Quotas
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Define exam title, session, faculty subject scope, and exact question type breakdown.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Examination Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., FCPS Part 1 Written Examination"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Session / Year
                  </label>
                  <input
                    type="text"
                    value={session}
                    onChange={(e) => setSession(e.target.value)}
                    placeholder="e.g., Jan 2027"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
                  />
                </div>
              </div>

              {/* Scoped Subject Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Authorized Subjects ({selectedSubjectIds.length} selected)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {allowedSubjects.map((subj) => {
                    const checked = selectedSubjectIds.includes(subj.id);
                    const count = scopedQuestions.filter((q) => q.subjectId === subj.id).length;
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => toggleSubjectSelection(subj.id)}
                        className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          checked
                            ? 'bg-indigo-50/70 border-indigo-700 text-indigo-950'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold">{subj.name}</span>
                          <span className="font-mono text-xs tabular-nums text-slate-500">
                            {count} items
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{subj.code}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Total Question Quota */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Total Question Quota
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[4, 6, 8, 10, 150, 200].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => applyTotalPreset(preset)}
                        className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                          totalQuota === preset
                            ? 'bg-indigo-900 text-white border-indigo-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={totalQuota}
                    onChange={(e) => {
                      const val = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                      setTotalQuota(val);
                    }}
                    className="w-32 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
                  />
                  <span className="text-xs text-slate-500">
                    Eligible bank pool for selected subject(s):{' '}
                    <strong className="font-mono tabular-nums text-slate-900">
                      {eligibleBank.length}
                    </strong>{' '}
                    questions
                  </span>
                </div>
              </div>

              {/* Breakdown by Question Type */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Quota Breakdown by Question Type
                  </label>
                  <span
                    className={`text-xs font-mono tabular-nums font-semibold ${
                      sumTypeQuotas === totalQuota ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    Allocated: {sumTypeQuotas} / {totalQuota}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {state.questionTypes.map((qt) => {
                    const avail = availableByType[qt.id] ?? 0;
                    const val = typeQuotas[qt.id] ?? 0;
                    const overAvail = val > avail;
                    return (
                      <div
                        key={qt.id}
                        className={`p-3.5 rounded-lg border ${
                          overAvail ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {qt.code} — {qt.name}
                            </div>
                            <div className="text-xs text-slate-500 font-mono tabular-nums">
                              Available in pool: {avail}
                            </div>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            value={val}
                            onChange={(e) => {
                              const num = Math.max(0, Number.parseInt(e.target.value, 10) || 0);
                              setTypeQuotas((prev) => ({ ...prev, [qt.id]: num }));
                            }}
                            className="w-20 px-2.5 py-1.5 text-sm font-mono tabular-nums text-right bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-700"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Step 1 Summary & CTA */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-950">Blueprint Summary</h3>
                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                    <dt className="text-slate-500">Title</dt>
                    <dd className="font-medium text-slate-900 text-right">{title || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                    <dt className="text-slate-500">Session</dt>
                    <dd className="font-mono text-slate-900">{session || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                    <dt className="text-slate-500">Subjects</dt>
                    <dd className="font-medium text-slate-900 text-right">
                      {allowedSubjects
                        .filter((s) => selectedSubjectIds.includes(s.id))
                        .map((s) => s.name)
                        .join(', ') || 'None'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                    <dt className="text-slate-500">Total Target</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-950">
                      {totalQuota} questions
                    </dd>
                  </div>
                </dl>

                {step1ValidationError && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{step1ValidationError}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={Boolean(step1ValidationError)}
                onClick={handleProceedToStep2}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 disabled:bg-slate-300 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                Continue to Question Selection
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ===================== STEP 2: SMART BROWSING & SELECTION ===================== */}
        {step === 2 && (
          <div className="space-y-5">
            {/* Sticky Quota Progress Bar */}
            <div
              className={`sticky top-0 z-20 border rounded-xl px-5 py-3.5 transition-colors ${
                quotaComplete
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-white border-slate-200 shadow-xs'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <div className="flex items-center gap-2">
                    {quotaComplete ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                    ) : (
                      <span className="text-xs font-semibold text-slate-500">Selection Quota:</span>
                    )}
                    <span
                      className={`text-sm font-bold font-mono tabular-nums ${
                        quotaComplete ? 'text-emerald-900' : 'text-slate-950'
                      }`}
                    >
                      {quotaComplete
                        ? `Completed (${selectedQuestions.length}/${totalQuota})`
                        : `Total: ${selectedQuestions.length} / ${totalQuota}`}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                    {state.questionTypes
                      .filter((qt) => (typeQuotas[qt.id] ?? 0) > 0)
                      .map((qt) => {
                        const cur = selectedCountByType[qt.id] ?? 0;
                        const tgt = typeQuotas[qt.id] ?? 0;
                        const met = cur === tgt;
                        return (
                          <span
                            key={qt.id}
                            className={
                              met
                                ? 'font-semibold text-emerald-800'
                                : 'font-medium text-slate-700'
                            }
                          >
                            {qt.code}: {cur}/{tgt}
                            {met ? ' ✓' : ''}
                          </span>
                        );
                      })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!quotaComplete && (
                    <button
                      type="button"
                      onClick={handleAutoFillRemaining}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Auto-Fill Remaining
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={!quotaComplete}
                    onClick={handleProceedToStep3}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${
                      quotaComplete
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    Generate Shuffled Sets
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Advanced Filter Panel */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-4 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search stem, code, or keyword..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
                  />
                </div>
                <div className="md:col-span-2">
                  <select
                    value={filterSubjectId}
                    onChange={(e) => {
                      setFilterSubjectId(e.target.value);
                      setFilterTopicId('ALL');
                      setFilterSubTopicId('ALL');
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
                  >
                    <option value="ALL">All Selected Subjects</option>
                    {filterSubjectsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <select
                    value={filterTopicId}
                    onChange={(e) => {
                      setFilterTopicId(e.target.value);
                      setFilterSubTopicId('ALL');
                    }}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
                  >
                    <option value="ALL">All Topics</option>
                    {filterTopicsList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <select
                    value={filterSubTopicId}
                    onChange={(e) => setFilterSubTopicId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
                  >
                    <option value="ALL">All Sub-topics</option>
                    {filterSubTopicsList.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <select
                    value={filterTypeId}
                    onChange={(e) => setFilterTypeId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
                  >
                    <option value="ALL">All Types</option>
                    {state.questionTypes.map((qt) => (
                      <option key={qt.id} value={qt.id}>
                        {qt.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Usage History Filter
                  </label>
                  <select
                    value={usageFilter}
                    onChange={(e) =>
                      setUsageFilter(e.target.value as 'ALL' | 'UNUSED' | 'NOT_2_YRS' | 'USED')
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
                  >
                    <option value="ALL">Any Usage History</option>
                    <option value="UNUSED">Unused Only (Fresh)</option>
                    <option value="NOT_2_YRS">Not Used in Last 2 Years</option>
                    <option value="USED">Previously Used</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Min Facility Index (FI)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={minFI}
                    onChange={(e) => setMinFI(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Min Discrimination Index (DI)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={minDI}
                    onChange={(e) => setMinDI(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Min Rho Reliability
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={minRho}
                    onChange={(e) => setMinRho(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
                  />
                </div>
              </div>
            </div>

            {/* Selectable Question List */}
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
              {filteredEligibleQuestions.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No questions match your active filters. Relax your psychometric or usage filters to see more items.
                </div>
              ) : (
                filteredEligibleQuestions.map((q) => {
                  const meta = getQuestionMeta(q);
                  const isSelected = selectedQuestionIds.includes(q.id);
                  const typeFull =
                    (selectedCountByType[q.typeId] ?? 0) >= (typeQuotas[q.typeId] ?? 0);
                  const isDisabled = !isSelected && typeFull;
                  const isExpanded = expandedQuestionId === q.id;

                  return (
                    <div
                      key={q.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-indigo-50/40' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-indigo-900">
                              {q.code}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-800">{meta.typeCode}</span>
                            <span aria-hidden="true">·</span>
                            <span>{meta.subjectName}</span>
                            <span aria-hidden="true">/</span>
                            <span>{meta.topicName}</span>
                            {meta.subTopicName && (
                              <>
                                <span aria-hidden="true">/</span>
                                <span>{meta.subTopicName}</span>
                              </>
                            )}
                          </div>

                          <p className="mt-2 text-sm font-medium text-slate-900 leading-relaxed">
                            {q.stem}
                          </p>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span
                              className={
                                q.usageHistory.length === 0
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-amber-700 font-medium'
                              }
                            >
                              {q.usageHistory.length === 0
                                ? 'Unused'
                                : `Past Usage: ${q.usageHistory.join(' · ')}`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedQuestionId(isExpanded ? null : q.id)
                              }
                              className="text-indigo-800 hover:underline font-medium cursor-pointer"
                            >
                              {isExpanded ? 'Hide options' : `Preview ${q.options.length} options`}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 lg:min-w-[195px]">
                          <div className="flex items-center gap-3.5 text-xs font-mono tabular-nums text-slate-700">
                            <div className="text-right">
                              <div className="text-[10px] font-sans text-slate-400">FI</div>
                              <div className="font-semibold">{q.facilityIndex.toFixed(2)}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-sans text-slate-400">DI</div>
                              <div className="font-semibold text-emerald-700">
                                {q.discriminationIndex.toFixed(2)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-sans text-slate-400">Rho</div>
                              <div className="font-semibold">{q.rho.toFixed(2)}</div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isDisabled}
                            onClick={() => toggleSelectQuestion(q)}
                            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                              isSelected
                                ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                : isDisabled
                                  ? 'bg-slate-100 text-slate-400 border border-slate-200'
                                  : 'bg-indigo-900 hover:bg-indigo-800 text-white'
                            }`}
                          >
                            {isSelected
                              ? 'Selected ✓'
                              : isDisabled
                                ? `${meta.typeCode} Quota Full`
                                : 'Select Question'}
                          </button>
                        </div>
                      </div>

                      {isExpanded && q.options.length > 0 && (
                        <div className="px-5 pb-4 pt-1 bg-slate-50/70 border-t border-slate-100 space-y-1.5">
                          {q.options.map((opt, idx) => (
                            <div
                              key={opt.id}
                              className="flex items-center justify-between gap-3 text-xs text-slate-700 py-1"
                            >
                              <span>
                                <strong className="font-mono mr-1.5">
                                  {String.fromCharCode(97 + idx)})
                                </strong>
                                {opt.text}
                              </span>
                              <span
                                className={`font-mono font-semibold shrink-0 ${
                                  opt.isCorrect ? 'text-emerald-700' : 'text-slate-400'
                                }`}
                              >
                                {meta.answerMode === 'single'
                                  ? opt.isCorrect
                                    ? 'CORRECT'
                                    : ''
                                  : opt.isCorrect
                                    ? 'TRUE'
                                    : 'FALSE'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ===================== STEP 3: DOUBLE SHUFFLING & SCRUTINY ===================== */}
        {step === 3 && (
          <div className="space-y-5">
            {/* Set Generator Control Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-950">
                  Step 3. Double Shuffling (Staggering) & Scrutiny Preview
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Each set independently shuffles question order AND internal option letters (a–e), recalculating verified Answer Keys automatically.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                    Number of Sets:
                  </label>
                  <select
                    value={setCount}
                    onChange={(e) => {
                      const nextCount = Number.parseInt(e.target.value, 10);
                      setSetCount(nextCount);
                      runDoubleShuffling(nextCount);
                    }}
                    className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} Sets (Set A – Set {String.fromCharCode(64 + n)})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => runDoubleShuffling(setCount)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Re-Shuffle All Sets
                </button>

                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Proceed to Export & Archive
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Integrity Verification Line */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-medium">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                Answer Key Integrity Verified:{' '}
                {generatedSets.every(verifySetIntegrity)
                  ? `All ${generatedSets.length} sets pass 100% option-to-answer-key alignment check.`
                  : 'Verification warning detected.'}
              </div>
              <span className="font-mono tabular-nums text-emerald-800">
                {selectedQuestions.length} items × {generatedSets.length} staggered sets
              </span>
            </div>

            {/* Tabbed Scrutiny View */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {generatedSets.map((s, idx) => (
                    <button
                      key={s.setLabel}
                      type="button"
                      onClick={() => setScrutinyTab(`set-${idx}`)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        scrutinyTab === `set-${idx}`
                          ? 'bg-indigo-900 text-white'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {s.setLabel}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setScrutinyTab('answer-keys')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      scrutinyTab === 'answer-keys'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-50'
                    }`}
                  >
                    All Answer Keys
                  </button>
                  <button
                    type="button"
                    onClick={() => setScrutinyTab('matrix')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      scrutinyTab === 'matrix'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Staggering Matrix
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-indigo-900 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Modify Selection
                </button>
              </div>

              {/* Tab Content: Individual Set Scrutiny */}
              {scrutinyTab.startsWith('set-') && (() => {
                const idx = Number.parseInt(scrutinyTab.replace('set-', ''), 10);
                const activeSet = generatedSets[idx];
                if (!activeSet) return null;

                return (
                  <div className="p-6 space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
                      <div>
                        <h3 className="text-base font-bold text-slate-950">
                          {title} — {activeSet.setLabel}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Session: {session} · Moderator Scrutiny Preview (correct answers highlighted below for verification)
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-indigo-900 font-semibold">
                        {activeSet.questions.length} Shuffled Questions
                      </span>
                    </div>

                    <div className="space-y-5">
                      {activeSet.questions.map((q) => {
                        const keyEntry = activeSet.answerKey.find((k) => k.number === q.number);
                        return (
                          <div
                            key={`${activeSet.setLabel}-${q.questionId}`}
                            className="pb-5 border-b border-slate-100 last:border-b-0 last:pb-0"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1.5">
                              <span className="font-mono font-semibold text-indigo-900">
                                Q{q.number} · Bank Ref: {q.originalCode} · {q.typeCode}
                              </span>
                              <span className="font-mono font-semibold text-emerald-700">
                                Key: {keyEntry?.correctSummary}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-slate-950 leading-relaxed">
                              {q.stem}
                            </p>
                            {q.options.length > 0 && (
                              <div className="mt-2.5 ml-2 space-y-1">
                                {q.options.map((opt) => (
                                  <div
                                    key={opt.originalOptionId}
                                    className={`flex items-start justify-between gap-3 px-3 py-1.5 rounded-md text-xs ${
                                      opt.isCorrect
                                        ? 'bg-emerald-50 text-emerald-950 font-medium'
                                        : 'text-slate-700'
                                    }`}
                                  >
                                    <span>
                                      <strong className="font-mono mr-2">{opt.letter})</strong>
                                      {opt.text}
                                    </span>
                                    <span
                                      className={`font-mono font-semibold shrink-0 ${
                                        opt.isCorrect ? 'text-emerald-700' : 'text-slate-400'
                                      }`}
                                    >
                                      {q.answerMode === 'single'
                                        ? opt.isCorrect
                                          ? 'KEY'
                                          : ''
                                        : opt.isCorrect
                                          ? 'T'
                                          : 'F'}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Tab Content: All Answer Keys Side-by-Side */}
              {scrutinyTab === 'answer-keys' && (
                <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {generatedSets.map((s) => (
                    <div
                      key={`ak-${s.setLabel}`}
                      className="border border-slate-200 rounded-lg overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-950">
                          {s.setLabel} — Official Answer Key
                        </span>
                        <span className="text-xs font-mono text-emerald-700 font-semibold">
                          Verified
                        </span>
                      </div>
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="px-3 py-2 text-left w-14">Q#</th>
                            <th className="px-3 py-2 text-left w-28">Bank Code</th>
                            <th className="px-3 py-2 text-left">Mapped Answer</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {s.answerKey.map((k) => (
                            <tr key={`${s.setLabel}-${k.number}`}>
                              <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                Q{k.number}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-600">
                                {k.originalCode}
                              </td>
                              <td className="px-3 py-2 font-mono font-semibold text-emerald-800">
                                {k.correctSummary}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {/* Tab Content: Cross-Set Staggering Matrix */}
              {scrutinyTab === 'matrix' && (
                <div className="p-6 overflow-x-auto">
                  <p className="text-xs text-slate-600 mb-3">
                    Cross-check how each Question Bank code is staggered into a distinct question number and recalculated answer key across sets.
                  </p>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-y border-slate-200 text-slate-700">
                        <th className="px-3 py-2.5 text-left font-semibold">Bank Code</th>
                        {generatedSets.map((s) => (
                          <th key={`m-h-${s.setLabel}`} className="px-3 py-2.5 text-left font-semibold">
                            {s.setLabel} Position & Key
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedQuestions.map((q) => (
                        <tr key={`m-r-${q.id}`}>
                          <td className="px-3 py-2.5 font-mono font-semibold text-indigo-900 whitespace-nowrap">
                            {q.code}
                          </td>
                          {generatedSets.map((s) => {
                            const found = s.answerKey.find((k) => k.questionId === q.id);
                            return (
                              <td
                                key={`m-c-${q.id}-${s.setLabel}`}
                                className="px-3 py-2.5 font-mono tabular-nums text-slate-800 whitespace-nowrap"
                              >
                                <span className="font-semibold text-slate-950">
                                  Q{found?.number}
                                </span>{' '}
                                <span className="text-slate-400">→</span>{' '}
                                <span className="text-emerald-800 font-semibold">
                                  {found?.correctSummary}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================== STEP 4: EXPORT & ARCHIVE ===================== */}
        {step === 4 && (
          <div className="space-y-6">
            {exportToast && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-3 text-xs font-medium text-indigo-950 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-indigo-700 shrink-0" />
                {exportToast}
              </div>
            )}

            {archivedExam && (
              <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-emerald-950">
                      Examination Finalized & Permanently Archived
                    </h3>
                    <p className="text-xs text-emerald-800 mt-0.5">
                      Saved "{archivedExam.title}" ({archivedExam.session}) with {archivedExam.sets.length} sets. Usage history has been automatically appended to all {archivedExam.selectedQuestionIds.length} included questions.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenArchive}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  View in Exam Archive
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left: Per-Set Word & Print Export Matrix */}
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-950">
                      Step 4. Export Word (.doc) & Print / PDF
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Download editable Word documents or print clean PDF copies with BCPS headers & page breaks.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleWordExport('all')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download All Sets (.doc)
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerPrint({ kind: 'all_package' }, 'Complete Exam Package')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print All / PDF
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-200">
                  {generatedSets.map((s, idx) => (
                    <div
                      key={`exp-${s.setLabel}`}
                      className="px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-950 flex items-center gap-2">
                          <Shuffle className="w-3.5 h-3.5 text-indigo-700" />
                          {s.setLabel}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                          {s.questions.length} shuffled questions · Answer Key verified
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleWordExport('paper', idx)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Paper (.doc)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWordExport('key', idx)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Answer Key (.doc)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerPrint({ kind: 'set_paper', setIndex: idx }, `${s.setLabel} Question Paper`)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print Paper
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerPrint({ kind: 'set_key', setIndex: idx }, `${s.setLabel} Answer Key`)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print Key
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Finalize & Archive Action Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <h3 className="text-base font-semibold text-slate-950">Finalize & Archive</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Finalizing permanently stores all {generatedSets.length} generated sets and Answer Keys in the Exam Archive and stamps{' '}
                    <strong className="text-slate-900">
                      "{session} - {title}"
                    </strong>{' '}
                    onto the Usage History of all {selectedQuestions.length} selected questions to prevent inadvertent reuse.
                  </p>

                  <dl className="space-y-2 text-xs pt-2 border-t border-slate-100">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Exam Session</dt>
                      <dd className="font-mono font-semibold text-slate-900">{session}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Questions Included</dt>
                      <dd className="font-mono tabular-nums font-semibold text-slate-900">
                        {selectedQuestions.length}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Shuffled Sets</dt>
                      <dd className="font-mono tabular-nums font-semibold text-slate-900">
                        {generatedSets.map((s) => s.setLabel).join(', ')}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={Boolean(archivedExam)}
                    onClick={handleFinalizeAndArchive}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed ${
                      archivedExam
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    }`}
                  >
                    <Archive className="w-4 h-4" />
                    {archivedExam ? 'Archived Successfully ✓' : 'Finalize & Archive Exam'}
                  </button>

                  {!archivedExam && (
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Back to Scrutiny
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Print-Only Output */}
      <PrintableExamDocument
        title={title}
        session={session}
        subjectIds={selectedSubjectIds}
        subjects={state.subjects}
        sets={generatedSets}
        mode={printMode}
      />
    </>
  );
};
