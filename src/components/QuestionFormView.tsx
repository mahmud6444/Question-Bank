import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Question, QuestionOption } from '../types';
import { findSimilarQuestions } from '../utils/similarity';

interface QuestionFormViewProps {
  editingQuestion: Question | null;
  onDone: () => void;
}

function createEmptyOptions(count: number, mode: 'single' | 'multi_tf' | 'text'): QuestionOption[] {
  if (mode === 'text') return [];
  return Array.from({ length: count }, (_, idx) => ({
    id: `opt-${Date.now().toString(36)}-${idx}`,
    text: '',
    isCorrect: mode === 'single' ? idx === 0 : false,
  }));
}

export const QuestionFormView: React.FC<QuestionFormViewProps> = ({
  editingQuestion,
  onDone,
}) => {
  const { state, addQuestion, updateQuestion } = useApp();

  const initialType = editingQuestion
    ? state.questionTypes.find((t) => t.id === editingQuestion.typeId) ?? state.questionTypes[0]
    : state.questionTypes[0];

  const initialSubject = editingQuestion
    ? state.subjects.find((s) => s.id === editingQuestion.subjectId) ?? state.subjects[0]
    : state.subjects[0];

  const [typeId, setTypeId] = useState(initialType.id);
  const [stem, setStem] = useState(editingQuestion?.stem ?? '');
  const [options, setOptions] = useState<QuestionOption[]>(
    editingQuestion
      ? editingQuestion.options.map((o) => ({ ...o }))
      : createEmptyOptions(initialType.defaultOptionCount, initialType.answerMode)
  );
  const [modelAnswer, setModelAnswer] = useState(editingQuestion?.modelAnswer ?? '');
  const [subjectId, setSubjectId] = useState(initialSubject?.id ?? '');
  const [topicId, setTopicId] = useState(
    editingQuestion?.topicId ?? initialSubject?.topics[0]?.id ?? ''
  );
  const [subTopicId, setSubTopicId] = useState(
    editingQuestion?.subTopicId ?? initialSubject?.topics[0]?.subTopics[0]?.id ?? ''
  );
  const [keywordsText, setKeywordsText] = useState(
    editingQuestion ? editingQuestion.keywords.join(', ') : ''
  );
  const [facilityIndex, setFacilityIndex] = useState(
    editingQuestion ? String(editingQuestion.facilityIndex) : '0.65'
  );
  const [discriminationIndex, setDiscriminationIndex] = useState(
    editingQuestion ? String(editingQuestion.discriminationIndex) : '0.38'
  );
  const [rho, setRho] = useState(editingQuestion ? String(editingQuestion.rho) : '0.35');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [expandedDuplicateId, setExpandedDuplicateId] = useState<string | null>(null);

  const selectedType = useMemo(
    () => state.questionTypes.find((t) => t.id === typeId) ?? state.questionTypes[0],
    [state.questionTypes, typeId]
  );

  const selectedSubject = useMemo(
    () => state.subjects.find((s) => s.id === subjectId),
    [state.subjects, subjectId]
  );

  const availableTopics = selectedSubject?.topics ?? [];
  const selectedTopic = availableTopics.find((t) => t.id === topicId);
  const availableSubTopics = selectedTopic?.subTopics ?? [];

  // Sync topic/subtopic when subject changes
  useEffect(() => {
    if (!selectedSubject) return;
    if (!selectedSubject.topics.some((t) => t.id === topicId)) {
      const firstTopic = selectedSubject.topics[0];
      setTopicId(firstTopic?.id ?? '');
      setSubTopicId(firstTopic?.subTopics[0]?.id ?? '');
    }
  }, [selectedSubject, topicId]);

  useEffect(() => {
    if (!selectedTopic) {
      setSubTopicId('');
      return;
    }
    if (!selectedTopic.subTopics.some((st) => st.id === subTopicId)) {
      setSubTopicId(selectedTopic.subTopics[0]?.id ?? '');
    }
  }, [selectedTopic, subTopicId]);

  // Real-time Auto-Duplicate Detection
  const duplicateMatches = useMemo(() => {
    return findSimilarQuestions(stem, state.questions, editingQuestion?.id, 0.34);
  }, [stem, state.questions, editingQuestion?.id]);

  const handleTypeChange = (newTypeId: string) => {
    setTypeId(newTypeId);
    const nextType = state.questionTypes.find((t) => t.id === newTypeId);
    if (!nextType) return;
    if (nextType.answerMode === 'text') {
      setOptions([]);
      return;
    }
    if (options.length === 0) {
      setOptions(createEmptyOptions(nextType.defaultOptionCount, nextType.answerMode));
    } else if (nextType.answerMode === 'single') {
      // Ensure exactly one correct answer
      const firstCorrectIdx = Math.max(
        0,
        options.findIndex((o) => o.isCorrect)
      );
      setOptions(
        options.map((o, idx) => ({ ...o, isCorrect: idx === firstCorrectIdx }))
      );
    }
  };

  const handleAddBranch = () => {
    if (options.length >= Math.max(selectedType.maxOptions, 8)) return;
    setOptions([
      ...options,
      {
        id: `opt-${Date.now().toString(36)}-${options.length}`,
        text: '',
        isCorrect: false,
      },
    ]);
  };

  const handleRemoveBranch = (idx: number) => {
    if (options.length <= Math.max(2, selectedType.minOptions)) return;
    const next = options.filter((_, i) => i !== idx);
    if (selectedType.answerMode === 'single' && !next.some((o) => o.isCorrect) && next.length > 0) {
      next[0].isCorrect = true;
    }
    setOptions(next);
  };

  const handleOptionText = (idx: number, val: string) => {
    setOptions(options.map((o, i) => (i === idx ? { ...o, text: val } : o)));
  };

  const handleSingleSelect = (idx: number) => {
    setOptions(options.map((o, i) => ({ ...o, isCorrect: i === idx })));
  };

  const handleMtfToggle = (idx: number, value: boolean) => {
    setOptions(options.map((o, i) => (i === idx ? { ...o, isCorrect: value } : o)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedBanner(null);

    if (stem.trim().length < 10) {
      setErrorMsg('Please enter a complete clinical question stem (at least 10 characters).');
      return;
    }
    if (!subjectId) {
      setErrorMsg('Please select a Subject.');
      return;
    }

    if (selectedType.answerMode !== 'text') {
      const cleanedOptions = options.map((o) => ({ ...o, text: o.text.trim() }));
      if (cleanedOptions.some((o) => o.text.length === 0)) {
        setErrorMsg('All option branches must contain text before saving.');
        return;
      }
      if (selectedType.answerMode === 'single') {
        const correctCount = cleanedOptions.filter((o) => o.isCorrect).length;
        if (correctCount !== 1) {
          setErrorMsg('Single Best Answer (SBA) requires exactly one correct answer selected.');
          return;
        }
      }
    }

    const fi = Math.min(1, Math.max(0, Number.parseFloat(facilityIndex) || 0));
    const di = Math.min(1, Math.max(-1, Number.parseFloat(discriminationIndex) || 0));
    const rhoVal = Math.min(1, Math.max(-1, Number.parseFloat(rho) || 0));

    const keywords = keywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);

    const payload = {
      typeId,
      stem: stem.trim(),
      options: selectedType.answerMode === 'text' ? [] : options.map((o) => ({ ...o, text: o.text.trim() })),
      modelAnswer: selectedType.answerMode === 'text' ? modelAnswer.trim() : undefined,
      subjectId,
      topicId,
      subTopicId,
      keywords,
      facilityIndex: Number(fi.toFixed(2)),
      discriminationIndex: Number(di.toFixed(2)),
      rho: Number(rhoVal.toFixed(2)),
      usageHistory: editingQuestion?.usageHistory ?? [],
    };

    if (editingQuestion) {
      updateQuestion(editingQuestion.id, payload);
      onDone();
    } else {
      const created = addQuestion(payload);
      setSavedBanner(`Saved question ${created.code} to the Question Bank.`);
      setStem('');
      setOptions(createEmptyOptions(selectedType.defaultOptionCount, selectedType.answerMode));
      setModelAnswer('');
      setKeywordsText('');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <button
            onClick={onDone}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-indigo-900 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Question Bank
          </button>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">
            {editingQuestion ? `Edit Question ${editingQuestion.code}` : 'Author New Question'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Structured clinical item authoring with real-time duplicate detection and psychometric metadata.
          </p>
        </div>
      </div>

      {savedBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            {savedBanner}
          </div>
          <button
            onClick={onDone}
            className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap cursor-pointer"
          >
            View in Bank
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center gap-2.5 text-sm font-medium text-rose-900">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Question Type & Taxonomy */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-950">
            1. Classification & Schema
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Question Type
              </label>
              <select
                value={typeId}
                onChange={(e) => handleTypeChange(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              >
                {state.questionTypes.map((qt) => (
                  <option key={qt.id} value={qt.id}>
                    {qt.code} — {qt.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 mt-1">{selectedType.description}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Subject
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              >
                {state.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Topic
              </label>
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                disabled={availableTopics.length === 0}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700 disabled:bg-slate-100"
              >
                {availableTopics.length === 0 ? (
                  <option value="">No topics configured</option>
                ) : (
                  availableTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Sub-topic
              </label>
              <select
                value={subTopicId}
                onChange={(e) => setSubTopicId(e.target.value)}
                disabled={availableSubTopics.length === 0}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700 disabled:bg-slate-100"
              >
                {availableSubTopics.length === 0 ? (
                  <option value="">No sub-topics configured</option>
                ) : (
                  availableSubTopics.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Clinical Stem & Auto-Duplicate Check */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-950">
              2. Question Stem & Options
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {stem.length} chars
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Clinical Stem / Lead-in
            </label>
            <textarea
              rows={4}
              value={stem}
              onChange={(e) => setStem(e.target.value)}
              placeholder="Enter the clinical vignette, investigation findings, and lead-in question..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700 leading-relaxed"
            />
          </div>

          {/* Real-Time Auto-Duplicate Warning or Verification */}
          {duplicateMatches.length > 0 ? (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                Auto-Duplicate Check Warning: {duplicateMatches.length} similar{' '}
                {duplicateMatches.length === 1 ? 'stem found' : 'stems found'} in the question bank
              </div>
              <div className="divide-y divide-amber-200/80">
                {duplicateMatches.map((m) => {
                  const isPreviewOpen = expandedDuplicateId === m.question.id;
                  return (
                    <div key={m.question.id} className="py-2 first:pt-0 last:pb-0 text-xs">
                      <div className="flex items-center justify-between gap-2 text-amber-950 font-medium">
                        <span className="font-mono font-semibold">{m.question.code}</span>
                        <div className="flex items-center gap-3">
                          <span className="font-mono tabular-nums text-amber-800">
                            {Math.round(m.score * 100)}% similarity
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDuplicateId(isPreviewOpen ? null : m.question.id)
                            }
                            className="text-amber-900 underline underline-offset-2 hover:text-amber-950 cursor-pointer"
                          >
                            {isPreviewOpen ? 'Hide' : 'Compare'}
                          </button>
                        </div>
                      </div>
                      <p className="text-amber-900/90 mt-1 leading-relaxed">{m.question.stem}</p>
                      {isPreviewOpen && m.question.options.length > 0 && (
                        <ul className="mt-2 ml-3 space-y-1 text-[11px] text-amber-950/90">
                          {m.question.options.map((opt, oIdx) => (
                            <li key={opt.id}>
                              <strong className="font-mono mr-1">
                                {String.fromCharCode(97 + oIdx)})
                              </strong>
                              {opt.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            stem.trim().length >= 18 && (
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                Auto-Duplicate Check: No matching stems detected in the current bank.
              </div>
            )
          )}

          {/* Dynamic Option Branches */}
          {selectedType.answerMode === 'text' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Model Answer / Marking Rubric
              </label>
              <textarea
                rows={3}
                value={modelAnswer}
                onChange={(e) => setModelAnswer(e.target.value)}
                placeholder="Enter key marking points for examiners..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Option Branches ({options.length}) —{' '}
                  {selectedType.answerMode === 'single'
                    ? 'Select exactly 1 Single Best Answer'
                    : 'Mark each branch independently as True or False'}
                </label>
                <button
                  type="button"
                  onClick={handleAddBranch}
                  disabled={options.length >= Math.max(selectedType.maxOptions, 8)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-800 hover:text-indigo-950 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Option Branch
                </button>
              </div>

              <div className="space-y-2.5">
                {options.map((opt, idx) => {
                  const letter = String.fromCharCode(97 + idx);
                  return (
                    <div
                      key={opt.id}
                      className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <div className="flex items-center gap-2.5 flex-1">
                        <span className="w-6 text-center font-mono text-xs font-semibold text-slate-600 shrink-0">
                          {letter})
                        </span>
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) => handleOptionText(idx, e.target.value)}
                          placeholder={`Option ${letter} text...`}
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-700"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 shrink-0">
                        {selectedType.answerMode === 'single' ? (
                          <button
                            type="button"
                            onClick={() => handleSingleSelect(idx)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                              opt.isCorrect
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                            }`}
                          >
                            {opt.isCorrect ? 'Best Answer' : 'Mark Correct'}
                          </button>
                        ) : (
                          <div className="inline-flex rounded-md border border-slate-300 bg-white overflow-hidden">
                            <button
                              type="button"
                              onClick={() => handleMtfToggle(idx, true)}
                              className={`px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                opt.isCorrect
                                  ? 'bg-emerald-700 text-white'
                                  : 'text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              True
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMtfToggle(idx, false)}
                              className={`px-3 py-1 text-xs font-semibold border-l border-slate-300 transition-colors cursor-pointer ${
                                !opt.isCorrect
                                  ? 'bg-slate-800 text-white'
                                  : 'text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              False
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveBranch(idx)}
                          disabled={options.length <= Math.max(2, selectedType.minOptions)}
                          title="Remove branch"
                          className="p-1.5 text-slate-400 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Keywords & Psychometrics */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-950">
            3. Keywords & Psychometric Quality Metrics
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Keywords (comma-separated)
            </label>
            <input
              type="text"
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              placeholder="e.g., neonatal jaundice, Rh isoimmunization, phototherapy"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Facility Index (0.00 – 1.00)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1"
                value={facilityIndex}
                onChange={(e) => setFacilityIndex(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
              <p className="text-[11px] text-slate-500 mt-1">Ideal difficulty: 0.30 – 0.75</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Discrimination Index (-1.00 – 1.00)
              </label>
              <input
                type="number"
                step="0.01"
                min="-1"
                max="1"
                value={discriminationIndex}
                onChange={(e) => setDiscriminationIndex(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
              <p className="text-[11px] text-slate-500 mt-1">Good discriminator: &ge; 0.30</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Rho Value (-1.00 – 1.00)
              </label>
              <input
                type="number"
                step="0.01"
                min="-1"
                max="1"
                value={rho}
                onChange={(e) => setRho(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
              <p className="text-[11px] text-slate-500 mt-1">Point-biserial reliability</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onDone}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {editingQuestion ? 'Save Changes' : 'Save Question to Bank'}
          </button>
        </div>
      </form>
    </div>
  );
};
