import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AnswerMode } from '../types';

export const ConfigView: React.FC = () => {
  const {
    state,
    addQuestionType,
    deleteQuestionType,
    addSubject,
    deleteSubject,
    addTopic,
    deleteTopic,
    addSubTopic,
    deleteSubTopic,
    resetDemoData,
  } = useApp();

  // Dynamic Question Type Form State
  const [qtCode, setQtCode] = useState('');
  const [qtName, setQtName] = useState('');
  const [qtMode, setQtMode] = useState<AnswerMode>('single');
  const [qtDefaultOpts, setQtDefaultOpts] = useState(5);
  const [qtDesc, setQtDesc] = useState('');
  const [qtFeedback, setQtFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Taxonomy Cascade State
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    state.subjects[0]?.id ?? ''
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    state.subjects[0]?.topics[0]?.id ?? ''
  );

  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [newTopicName, setNewTopicName] = useState('');
  const [newSubTopicName, setNewSubTopicName] = useState('');
  const [taxError, setTaxError] = useState<string | null>(null);

  // Reset Demo Data inline confirmation
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const activeSubject =
    state.subjects.find((s) => s.id === selectedSubjectId) ?? state.subjects[0] ?? null;
  const activeTopic =
    activeSubject?.topics.find((t) => t.id === selectedTopicId) ??
    activeSubject?.topics[0] ??
    null;

  const handleAddQuestionType = (e: React.FormEvent) => {
    e.preventDefault();
    setQtFeedback(null);
    const code = qtCode.trim().toUpperCase();
    const name = qtName.trim();
    if (!code || !name) {
      setQtFeedback({ kind: 'err', text: 'Enter both a short Code (e.g., EMQ) and a Name.' });
      return;
    }
    if (state.questionTypes.some((t) => t.code.toUpperCase() === code)) {
      setQtFeedback({ kind: 'err', text: `Question type "${code}" already exists.` });
      return;
    }
    addQuestionType({
      code,
      name,
      answerMode: qtMode,
      defaultOptionCount: qtMode === 'text' ? 0 : qtDefaultOpts,
      minOptions: qtMode === 'text' ? 0 : 2,
      maxOptions: qtMode === 'text' ? 0 : 8,
      description: qtDesc.trim() || `${name} (${code}) custom schema.`,
    });
    setQtCode('');
    setQtName('');
    setQtDesc('');
    setQtFeedback({
      kind: 'ok',
      text: `Added "${code} — ${name}". It is now immediately available in Question Entry and Exam Builder.`,
    });
  };

  const handleDeleteType = (id: string) => {
    setQtFeedback(null);
    const res = deleteQuestionType(id);
    if (!res.ok && res.error) {
      setQtFeedback({ kind: 'err', text: res.error });
    }
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    setTaxError(null);
    if (!newSubjectName.trim()) return;
    addSubject(newSubjectName, newSubjectCode);
    setNewSubjectName('');
    setNewSubjectCode('');
  };

  const handleAddTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !newTopicName.trim()) return;
    addTopic(activeSubject.id, newTopicName);
    setNewTopicName('');
  };

  const handleAddSubTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !activeTopic || !newSubTopicName.trim()) return;
    addSubTopic(activeSubject.id, activeTopic.id, newSubTopicName);
    setNewSubTopicName('');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-950 tracking-tight">
          Dynamic Configuration & Taxonomy
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Configure examination question schemas (SBA, MTF, or custom types like EMQ/SAQ), manage the Subject → Topic → Sub-topic hierarchy, and control demo persistence.
        </p>
      </div>

      {/* SECTION 1: Dynamic Question Types */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-950">
            1. Dynamic Question Types
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Add new assessment formats dynamically without code changes.
          </p>
        </div>

        <div className="p-6 space-y-6">
          {qtFeedback && (
            <div
              className={`p-3.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
                qtFeedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {qtFeedback.kind === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
              )}
              {qtFeedback.text}
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="px-4 py-2.5 text-left w-24">Code</th>
                  <th className="px-4 py-2.5 text-left">Question Type</th>
                  <th className="px-4 py-2.5 text-left">Answer Schema</th>
                  <th className="px-4 py-2.5 text-right w-28">Default Opts</th>
                  <th className="px-4 py-2.5 text-right w-20">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.questionTypes.map((qt) => (
                  <tr key={qt.id}>
                    <td className="px-4 py-3 font-mono font-semibold text-indigo-900">
                      {qt.code}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{qt.name}</div>
                      <div className="text-slate-500 mt-0.5">{qt.description}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {qt.answerMode === 'single'
                        ? 'Single Best Answer (1 correct)'
                        : qt.answerMode === 'multi_tf'
                          ? 'Multiple True/False (per-branch)'
                          : 'Written / Model Answer'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {qt.answerMode === 'text' ? '—' : qt.defaultOptionCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {qt.isSystem ? (
                        <span className="text-[11px] text-slate-400 font-medium">System</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDeleteType(qt.id)}
                          className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                          title="Delete custom type"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={handleAddQuestionType}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100 items-end"
          >
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Code
              </label>
              <input
                type="text"
                value={qtCode}
                onChange={(e) => setQtCode(e.target.value)}
                placeholder="e.g., EMQ"
                className="w-full px-3 py-2 text-xs font-mono uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={qtName}
                onChange={(e) => setQtName(e.target.value)}
                placeholder="e.g., Extended Matching Question"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Answer Behavior
              </label>
              <select
                value={qtMode}
                onChange={(e) => setQtMode(e.target.value as AnswerMode)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              >
                <option value="single">Single Correct Choice (Radio)</option>
                <option value="multi_tf">Multiple True/False (Per Branch)</option>
                <option value="text">Written / SAQ (Model Answer)</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Default Options
              </label>
              <input
                type="number"
                min={2}
                max={8}
                disabled={qtMode === 'text'}
                value={qtDefaultOpts}
                onChange={(e) =>
                  setQtDefaultOpts(Math.max(2, Math.min(8, Number.parseInt(e.target.value, 10) || 4)))
                }
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Type
              </button>
            </div>
            <div className="md:col-span-12">
              <input
                type="text"
                value={qtDesc}
                onChange={(e) => setQtDesc(e.target.value)}
                placeholder="Optional description of clinical format and marking rules..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
              />
            </div>
          </form>
        </div>
      </div>

      {/* SECTION 2: 3-Column Taxonomy Hierarchy */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              2. Academic Taxonomy (Subject → Topic → Sub-topic)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a Subject to inspect and edit its Topics, then select a Topic to manage its Sub-topics.
            </p>
          </div>
        </div>

        {taxError && (
          <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs font-medium text-rose-900">
            {taxError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Column 1: Subjects */}
          <div className="p-5 space-y-4">
            <h3 className="text-xs font-semibold text-slate-500">
              Subjects ({state.subjects.length})
            </h3>
            <div className="space-y-1.5">
              {state.subjects.map((subj) => {
                const isSelected = activeSubject?.id === subj.id;
                const qCount = state.questions.filter((q) => q.subjectId === subj.id).length;
                return (
                  <div
                    key={subj.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg transition-colors ${
                      isSelected ? 'bg-indigo-50 text-indigo-950' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubjectId(subj.id);
                        setSelectedTopicId(subj.topics[0]?.id ?? '');
                      }}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-semibold truncate">{subj.name}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {subj.code} · {subj.topics.length} topics · {qCount} Qs
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTaxError(null);
                        const res = deleteSubject(subj.id);
                        if (!res.ok && res.error) setTaxError(res.error);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                      title="Delete subject"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddSubject} className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  placeholder="New Subject name"
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-700"
                />
                <input
                  type="text"
                  value={newSubjectCode}
                  onChange={(e) => setNewSubjectCode(e.target.value)}
                  placeholder="Code"
                  className="w-16 px-2 py-1.5 text-xs font-mono uppercase bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-700"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Subject
              </button>
            </form>
          </div>

          {/* Column 2: Topics */}
          <div className="p-5 space-y-4">
            <h3 className="text-xs font-semibold text-slate-500">
              Topics in {activeSubject?.name ?? '—'} ({activeSubject?.topics.length ?? 0})
            </h3>
            <div className="space-y-1.5">
              {activeSubject?.topics.map((topic) => {
                const isSelected = activeTopic?.id === topic.id;
                return (
                  <div
                    key={topic.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg transition-colors ${
                      isSelected ? 'bg-indigo-50 text-indigo-950' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedTopicId(topic.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="text-sm font-medium truncate">{topic.name}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {topic.subTopics.length} sub-topics
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTopic(activeSubject.id, topic.id)}
                      className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                      title="Delete topic"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
              {activeSubject && activeSubject.topics.length === 0 && (
                <p className="text-xs text-slate-400 py-4 text-center">No topics yet.</p>
              )}
            </div>

            {activeSubject && (
              <form onSubmit={handleAddTopic} className="pt-3 border-t border-slate-100 space-y-2">
                <input
                  type="text"
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  placeholder={`Add topic under ${activeSubject.name}...`}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-700"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Topic
                </button>
              </form>
            )}
          </div>

          {/* Column 3: Sub-topics */}
          <div className="p-5 space-y-4">
            <h3 className="text-xs font-semibold text-slate-500">
              Sub-topics in {activeTopic?.name ?? '—'} ({activeTopic?.subTopics.length ?? 0})
            </h3>
            <div className="space-y-1.5">
              {activeTopic?.subTopics.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 text-slate-800"
                >
                  <span className="text-sm truncate">{st.name}</span>
                  {activeSubject && (
                    <button
                      type="button"
                      onClick={() => deleteSubTopic(activeSubject.id, activeTopic.id, st.id)}
                      className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                      title="Delete sub-topic"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {(!activeTopic || activeTopic.subTopics.length === 0) && (
                <p className="text-xs text-slate-400 py-4 text-center">No sub-topics yet.</p>
              )}
            </div>

            {activeSubject && activeTopic && (
              <form
                onSubmit={handleAddSubTopic}
                className="pt-3 border-t border-slate-100 space-y-2"
              >
                <input
                  type="text"
                  value={newSubTopicName}
                  onChange={(e) => setNewSubTopicName(e.target.value)}
                  placeholder={`Add sub-topic under ${activeTopic.name}...`}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-700"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Sub-topic
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 3: Demo Persistence & Reset */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-950">
            3. Local Storage & Demo Data Reset
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            All changes are automatically persisted in your browser&apos;s localStorage. Reset anytime to restore the original 25 medical questions, taxonomy, and demo roles.
          </p>
          {resetDone && (
            <p className="text-xs font-semibold text-emerald-700 mt-2">
              Demo database restored to initial BCPS seed state.
            </p>
          )}
        </div>

        <div className="shrink-0">
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  setConfirmReset(false);
                  setResetDone(true);
                  setTimeout(() => setResetDone(false), 4000);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Demo Data
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
