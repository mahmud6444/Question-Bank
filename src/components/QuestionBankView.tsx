import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Download,
  Edit3,
  FilePlus2,
  FolderSync,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Question } from '../types';
import { downloadTextFile } from '../utils/exportDoc';

interface QuestionBankViewProps {
  onCreateNew: () => void;
  onEditQuestion: (question: Question) => void;
}

type SortField = 'code' | 'subject' | 'type' | 'fi' | 'di' | 'rho' | 'usage';
type SortDir = 'asc' | 'desc';

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  onCreateNew,
  onEditQuestion,
}) => {
  const {
    state,
    currentUser,
    allowedSubjects,
    scopedQuestions,
    addQuestion,
    deleteQuestion,
    bulkDeleteQuestions,
    bulkUpdateQuestionsTaxonomy,
  } = useApp();

  // Search & Filter State
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [subTopicFilter, setSubTopicFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [usageFilter, setUsageFilter] = useState<'ALL' | 'UNUSED' | 'USED'>('ALL');

  // Table Sorting & Inspection State
  const [sortField, setSortField] = useState<SortField>('code');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Real-Time Bulk Selection State
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [moveSubjectId, setMoveSubjectId] = useState(state.subjects[0]?.id ?? '');
  const [moveTopicId, setMoveTopicId] = useState(state.subjects[0]?.topics[0]?.id ?? '');
  const [moveSubTopicId, setMoveSubTopicId] = useState(
    state.subjects[0]?.topics[0]?.subTopics[0]?.id ?? ''
  );
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  const selectAllRef = useRef<HTMLInputElement>(null);
  const canModify = currentUser.role === 'admin' || currentUser.role === 'operator';

  // Cascading filter lists
  const availableTopics = useMemo(() => {
    if (subjectFilter === 'ALL') {
      return allowedSubjects.flatMap((s) => s.topics);
    }
    return allowedSubjects.find((s) => s.id === subjectFilter)?.topics ?? [];
  }, [allowedSubjects, subjectFilter]);

  const availableSubTopics = useMemo(() => {
    if (topicFilter === 'ALL') {
      return availableTopics.flatMap((t) => t.subTopics);
    }
    return availableTopics.find((t) => t.id === topicFilter)?.subTopics ?? [];
  }, [availableTopics, topicFilter]);

  const getTaxonomyLabels = (q: Question) => {
    const subj = state.subjects.find((s) => s.id === q.subjectId);
    const topic = subj?.topics.find((t) => t.id === q.topicId);
    const subTopic = topic?.subTopics.find((st) => st.id === q.subTopicId);
    const qType = state.questionTypes.find((qt) => qt.id === q.typeId);
    return {
      subjectName: subj?.name ?? 'Unknown',
      topicName: topic?.name ?? 'General',
      subTopicName: subTopic?.name ?? '',
      typeCode: qType?.code ?? 'Q',
      typeName: qType?.name ?? 'Question',
      answerMode: qType?.answerMode ?? 'single',
    };
  };

  // Filtered & Sorted Table Data
  const filteredQuestions = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    const filtered = scopedQuestions.filter((q) => {
      if (subjectFilter !== 'ALL' && q.subjectId !== subjectFilter) return false;
      if (topicFilter !== 'ALL' && q.topicId !== topicFilter) return false;
      if (subTopicFilter !== 'ALL' && q.subTopicId !== subTopicFilter) return false;
      if (typeFilter !== 'ALL' && q.typeId !== typeFilter) return false;
      if (usageFilter === 'UNUSED' && q.usageHistory.length > 0) return false;
      if (usageFilter === 'USED' && q.usageHistory.length === 0) return false;
      if (qLower) {
        const meta = getTaxonomyLabels(q);
        const matchCode = q.code.toLowerCase().includes(qLower);
        const matchStem = q.stem.toLowerCase().includes(qLower);
        const matchKw = q.keywords.some((k) => k.toLowerCase().includes(qLower));
        const matchTax =
          meta.subjectName.toLowerCase().includes(qLower) ||
          meta.topicName.toLowerCase().includes(qLower) ||
          meta.subTopicName.toLowerCase().includes(qLower);
        if (!matchCode && !matchStem && !matchKw && !matchTax) return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortField) {
        case 'code':
          return a.code.localeCompare(b.code) * dir;
        case 'subject': {
          const sa = state.subjects.find((s) => s.id === a.subjectId)?.name ?? '';
          const sb = state.subjects.find((s) => s.id === b.subjectId)?.name ?? '';
          return sa.localeCompare(sb) * dir;
        }
        case 'type': {
          const ta = state.questionTypes.find((t) => t.id === a.typeId)?.code ?? '';
          const tb = state.questionTypes.find((t) => t.id === b.typeId)?.code ?? '';
          return ta.localeCompare(tb) * dir;
        }
        case 'fi':
          return (a.facilityIndex - b.facilityIndex) * dir;
        case 'di':
          return (a.discriminationIndex - b.discriminationIndex) * dir;
        case 'rho':
          return (a.rho - b.rho) * dir;
        case 'usage':
          return (a.usageHistory.length - b.usageHistory.length) * dir;
        default:
          return 0;
      }
    });
  }, [
    scopedQuestions,
    search,
    subjectFilter,
    topicFilter,
    subTopicFilter,
    typeFilter,
    usageFilter,
    sortField,
    sortDir,
    state.subjects,
    state.questionTypes,
  ]);

  // Prune stale selections if questions are deleted or role scope changes
  useEffect(() => {
    const validSet = new Set(scopedQuestions.map((q) => q.id));
    setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
  }, [scopedQuestions]);

  const visibleIds = useMemo(() => filteredQuestions.map((q) => q.id), [filteredQuestions]);
  const selectedVisibleCount = useMemo(
    () => visibleIds.filter((id) => selectedIds.includes(id)).length,
    [visibleIds, selectedIds]
  );

  const allVisibleSelected =
    visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected =
    selectedVisibleCount > 0 && selectedVisibleCount < visibleIds.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const showToast = (msg: string) => {
    setFeedbackNotice(msg);
    setTimeout(() => setFeedbackNotice(null), 3500);
  };

  const handleDuplicateQuestion = (q: Question) => {
    const cloned = addQuestion({
      typeId: q.typeId,
      stem: `${q.stem} (Copy)`,
      options: q.options.map((o, idx) => ({
        ...o,
        id: `dup-${Date.now().toString(36)}-${idx}`,
      })),
      modelAnswer: q.modelAnswer,
      subjectId: q.subjectId,
      topicId: q.topicId,
      subTopicId: q.subTopicId,
      keywords: [...q.keywords],
      facilityIndex: q.facilityIndex,
      discriminationIndex: q.discriminationIndex,
      rho: q.rho,
      usageHistory: [],
    });
    showToast(`Cloned ${q.code} as ${cloned.code}.`);
  };

  const handleBulkExport = (format: 'json' | 'csv') => {
    const selectedSet = new Set(selectedIds);
    const items = scopedQuestions.filter((q) => selectedSet.has(q.id));
    if (items.length === 0) return;

    if (format === 'json') {
      const payload = items.map((q) => {
        const meta = getTaxonomyLabels(q);
        const answerStr =
          meta.answerMode === 'single'
            ? String.fromCharCode(97 + Math.max(0, q.options.findIndex((o) => o.isCorrect)))
            : meta.answerMode === 'multi_tf'
              ? q.options.map((o) => (o.isCorrect ? 'T' : 'F')).join(',')
              : q.modelAnswer ?? '';
        return {
          code: q.code,
          type: meta.typeCode,
          subject: meta.subjectName,
          topic: meta.topicName,
          subTopic: meta.subTopicName,
          stem: q.stem,
          options: q.options.map((o) => o.text),
          answer: answerStr,
          keywords: q.keywords,
          facilityIndex: q.facilityIndex,
          discriminationIndex: q.discriminationIndex,
          rho: q.rho,
          usageHistory: q.usageHistory,
        };
      });
      downloadTextFile(
        JSON.stringify(payload, null, 2),
        `bcps_questions_${items.length}.json`,
        'application/json'
      );
      showToast(`Exported ${items.length} selected question(s) as JSON.`);
    } else {
      const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
      const header =
        'code,type,subject,topic,subTopic,stem,optA,optB,optC,optD,optE,answer,keywords,facilityIndex,discriminationIndex,rho';
      const rows = items.map((q) => {
        const meta = getTaxonomyLabels(q);
        const answerStr =
          meta.answerMode === 'single'
            ? String.fromCharCode(97 + Math.max(0, q.options.findIndex((o) => o.isCorrect)))
            : meta.answerMode === 'multi_tf'
              ? q.options.map((o) => (o.isCorrect ? 'T' : 'F')).join(',')
              : q.modelAnswer ?? '';
        return [
          esc(q.code),
          esc(meta.typeCode),
          esc(meta.subjectName),
          esc(meta.topicName),
          esc(meta.subTopicName),
          esc(q.stem),
          esc(q.options[0]?.text ?? ''),
          esc(q.options[1]?.text ?? ''),
          esc(q.options[2]?.text ?? ''),
          esc(q.options[3]?.text ?? ''),
          esc(q.options[4]?.text ?? ''),
          esc(answerStr),
          esc(q.keywords.join(';')),
          q.facilityIndex.toFixed(2),
          q.discriminationIndex.toFixed(2),
          q.rho.toFixed(2),
        ].join(',');
      });
      downloadTextFile(
        [header, ...rows].join('\n'),
        `bcps_questions_${items.length}.csv`,
        'text/csv;charset=utf-8'
      );
      showToast(`Exported ${items.length} selected question(s) as CSV.`);
    }
  };

  const handleBulkDeleteConfirm = () => {
    const count = selectedIds.length;
    bulkDeleteQuestions(selectedIds);
    setSelectedIds([]);
    setConfirmBulkDelete(false);
    showToast(`Deleted ${count} selected question(s) from the repository.`);
  };

  const moveSubjectObj = state.subjects.find((s) => s.id === moveSubjectId);
  const moveTopicObj = moveSubjectObj?.topics.find((t) => t.id === moveTopicId);

  const handleApplyBulkMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveSubjectId || selectedIds.length === 0) return;
    const count = selectedIds.length;
    bulkUpdateQuestionsTaxonomy(selectedIds, moveSubjectId, moveTopicId, moveSubTopicId);
    setBulkMoveOpen(false);
    setSelectedIds([]);
    showToast(`Reassigned ${count} question(s) to updated taxonomy.`);
  };

  const resetFilters = () => {
    setSearch('');
    setSubjectFilter('ALL');
    setTopicFilter('ALL');
    setSubTopicFilter('ALL');
    setTypeFilter('ALL');
    setUsageFilter('ALL');
  };

  const hasActiveFilters =
    search !== '' ||
    subjectFilter !== 'ALL' ||
    topicFilter !== 'ALL' ||
    subTopicFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    usageFilter !== 'ALL';

  const filteredSummary = useMemo(() => {
    const count = filteredQuestions.length;
    if (count === 0) {
      return { count: 0, unused: 0, meanFI: 0, meanDI: 0, meanRho: 0 };
    }
    const unused = filteredQuestions.filter((q) => q.usageHistory.length === 0).length;
    const meanFI = filteredQuestions.reduce((s, q) => s + q.facilityIndex, 0) / count;
    const meanDI = filteredQuestions.reduce((s, q) => s + q.discriminationIndex, 0) / count;
    const meanRho = filteredQuestions.reduce((s, q) => s + q.rho, 0) / count;
    return { count, unused, meanFI, meanDI, meanRho };
  }, [filteredQuestions]);

  const SortButton: React.FC<{ field: SortField; label: string; alignRight?: boolean }> = ({
    field,
    label,
    alignRight,
  }) => (
    <button
      type="button"
      onClick={() => handleSort(field)}
      className={`inline-flex items-center gap-1 hover:text-slate-950 transition-colors cursor-pointer ${
        alignRight ? 'justify-end ml-auto' : ''
      } ${sortField === field ? 'text-indigo-900 font-semibold' : 'text-slate-600'}`}
    >
      <span>{label}</span>
      <ArrowUpDown className="w-3 h-3 opacity-60" />
    </button>
  );

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">
            Question Bank Repository
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Showing{' '}
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {filteredQuestions.length}
            </span>{' '}
            of <span className="font-mono tabular-nums">{scopedQuestions.length}</span> authorized
            items
            {currentUser.role === 'moderator' && currentUser.assignedSubjectIds !== 'ALL'
              ? ` · Scoped to ${allowedSubjects.map((s) => s.name).join(', ')}`
              : ''}
          </p>
        </div>

        {canModify && (
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            New Question
          </button>
        )}
      </div>

      {/* Live Psychometric Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Matched Items</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-950">
            {filteredSummary.count}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Unused / Fresh</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700">
            {filteredSummary.unused}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Mean Facility (FI)</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-950">
            {filteredSummary.meanFI.toFixed(2)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500">Mean Discrim. (DI)</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-indigo-900">
            {filteredSummary.meanDI.toFixed(2)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 col-span-2 sm:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">Mean Rho</div>
          <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-950">
            {filteredSummary.meanRho.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackNotice && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs font-medium text-emerald-900 flex items-center justify-between">
          <span>{feedbackNotice}</span>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, stem, topic, or keyword..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700 transition-colors"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by Subject"
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setTopicFilter('ALL');
                setSubTopicFilter('ALL');
              }}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
            >
              <option value="ALL">All Subjects ({allowedSubjects.length})</option>
              {allowedSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by Topic"
              value={topicFilter}
              onChange={(e) => {
                setTopicFilter(e.target.value);
                setSubTopicFilter('ALL');
              }}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
            >
              <option value="ALL">All Topics</option>
              {availableTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by Sub-topic"
              value={subTopicFilter}
              onChange={(e) => setSubTopicFilter(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
            >
              <option value="ALL">All Sub-topics</option>
              {availableSubTopics.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1">
            <select
              aria-label="Filter by Type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
            >
              <option value="ALL">Type</option>
              {state.questionTypes.map((qt) => (
                <option key={qt.id} value={qt.id}>
                  {qt.code}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1">
            <select
              aria-label="Filter by Usage"
              value={usageFilter}
              onChange={(e) => setUsageFilter(e.target.value as 'ALL' | 'UNUSED' | 'USED')}
              className="w-full px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
            >
              <option value="ALL">Usage</option>
              <option value="UNUSED">Unused</option>
              <option value="USED">Used</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
            <span>
              Filtered results: <strong className="font-mono tabular-nums text-slate-900">{filteredQuestions.length}</strong>
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-medium text-indigo-800 hover:text-indigo-950 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* Real-Time Bulk Selection Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-indigo-950 text-white rounded-xl px-5 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono tabular-nums font-bold text-indigo-200">
              {selectedIds.length} selected
            </span>
            <span aria-hidden="true" className="text-indigo-400">
              ·
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setConfirmBulkDelete(false);
                setBulkMoveOpen(false);
              }}
              className="text-indigo-200 hover:text-white underline underline-offset-2 cursor-pointer"
            >
              Clear selection
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulkExport('csv')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-900 hover:bg-indigo-800 text-white border border-indigo-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => handleBulkExport('json')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-900 hover:bg-indigo-800 text-white border border-indigo-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>

            {canModify && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setBulkMoveOpen((v) => !v);
                    setConfirmBulkDelete(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-900 hover:bg-indigo-800 text-white border border-indigo-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FolderSync className="w-3.5 h-3.5" />
                  Reassign Taxonomy
                </button>

                {confirmBulkDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleBulkDeleteConfirm}
                      className="px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Confirm Delete ({selectedIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkDelete(false)}
                      className="px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmBulkDelete(true);
                      setBulkMoveOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-rose-600/90 hover:bg-rose-600 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Selected
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Inline Bulk Taxonomy Reassignment Drawer */}
      {bulkMoveOpen && selectedIds.length > 0 && canModify && (
        <form
          onSubmit={handleApplyBulkMove}
          className="bg-white border border-indigo-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Target Subject
            </label>
            <select
              value={moveSubjectId}
              onChange={(e) => {
                const sid = e.target.value;
                setMoveSubjectId(sid);
                const subj = state.subjects.find((s) => s.id === sid);
                const firstTopic = subj?.topics[0];
                setMoveTopicId(firstTopic?.id ?? '');
                setMoveSubTopicId(firstTopic?.subTopics[0]?.id ?? '');
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            >
              {state.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Target Topic
            </label>
            <select
              value={moveTopicId}
              onChange={(e) => {
                const tid = e.target.value;
                setMoveTopicId(tid);
                const top = moveSubjectObj?.topics.find((t) => t.id === tid);
                setMoveSubTopicId(top?.subTopics[0]?.id ?? '');
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            >
              {(moveSubjectObj?.topics ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Target Sub-topic
            </label>
            <select
              value={moveSubTopicId}
              onChange={(e) => setMoveSubTopicId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            >
              {(moveTopicObj?.subTopics ?? []).map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Apply to {selectedIds.length} Item(s)
            </button>
            <button
              type="button"
              onClick={() => setBulkMoveOpen(false)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* High-Density Searchable Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredQuestions.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-base font-semibold text-slate-900">No matching questions found</p>
            <p className="text-sm text-slate-500 mt-1">
              Adjust your search terms or taxonomy filters, or add a new clinical question.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 px-4 py-2 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer"
              >
                Reset all filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="w-10 px-4 py-3 text-left">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Select all visible questions"
                      className="rounded border-slate-300 text-indigo-900 focus:ring-indigo-700 cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-3 text-left whitespace-nowrap w-32">
                    <SortButton field="code" label="Code" />
                  </th>
                  <th className="px-3 py-3 text-left whitespace-nowrap w-16">
                    <SortButton field="type" label="Type" />
                  </th>
                  <th className="px-3 py-3 text-left min-w-[300px]">
                    <SortButton field="subject" label="Question Stem & Taxonomy" />
                  </th>
                  <th className="px-3 py-3 text-left whitespace-nowrap w-36">
                    <SortButton field="usage" label="Usage" />
                  </th>
                  <th className="px-3 py-3 text-right whitespace-nowrap w-16">
                    <SortButton field="fi" label="FI" alignRight />
                  </th>
                  <th className="px-3 py-3 text-right whitespace-nowrap w-16">
                    <SortButton field="di" label="DI" alignRight />
                  </th>
                  <th className="px-3 py-3 text-right whitespace-nowrap w-16">
                    <SortButton field="rho" label="Rho" alignRight />
                  </th>
                  <th className="px-4 py-3 text-right whitespace-nowrap w-36">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {filteredQuestions.map((q) => {
                  const meta = getTaxonomyLabels(q);
                  const isSelected = selectedIds.includes(q.id);
                  const isExpanded = expandedId === q.id;

                  return (
                    <React.Fragment key={q.id}>
                      <tr
                        className={`transition-colors ${
                          isSelected
                            ? 'bg-indigo-50/50 hover:bg-indigo-50/70'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="px-4 py-3 align-top">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRow(q.id)}
                            aria-label={`Select ${q.code}`}
                            className="mt-0.5 rounded border-slate-300 text-indigo-900 focus:ring-indigo-700 cursor-pointer"
                          />
                        </td>

                        <td className="px-3 py-3 align-top font-mono font-semibold text-indigo-900 whitespace-nowrap">
                          {q.code}
                        </td>

                        <td className="px-3 py-3 align-top font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {meta.typeCode}
                        </td>

                        <td className="px-3 py-3 align-top">
                          <div className="text-[11px] text-slate-500">
                            <span className="font-medium text-slate-700">{meta.subjectName}</span>
                            <span aria-hidden="true"> / </span>
                            <span>{meta.topicName}</span>
                            {meta.subTopicName && (
                              <>
                                <span aria-hidden="true"> / </span>
                                <span>{meta.subTopicName}</span>
                              </>
                            )}
                          </div>
                          <p className="mt-1 text-xs sm:text-[13px] font-medium text-slate-900 leading-snug line-clamp-2">
                            {q.stem}
                          </p>
                        </td>

                        <td className="px-3 py-3 align-top whitespace-nowrap">
                          {q.usageHistory.length === 0 ? (
                            <span className="font-medium text-emerald-700">Unused</span>
                          ) : (
                            <div>
                              <div className="font-medium text-amber-800 font-mono tabular-nums">
                                {q.usageHistory.length}× used
                              </div>
                              <div
                                className="text-[11px] text-slate-500 truncate max-w-[130px]"
                                title={q.usageHistory.join(' · ')}
                              >
                                {q.usageHistory[0]}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3 align-top text-right font-mono tabular-nums text-slate-800">
                          {q.facilityIndex.toFixed(2)}
                        </td>

                        <td
                          className={`px-3 py-3 align-top text-right font-mono tabular-nums font-semibold ${
                            q.discriminationIndex >= 0.3 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {q.discriminationIndex.toFixed(2)}
                        </td>

                        <td className="px-3 py-3 align-top text-right font-mono tabular-nums text-slate-700">
                          {q.rho.toFixed(2)}
                        </td>

                        <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : q.id)}
                              title={isExpanded ? 'Collapse details' : 'Inspect options & key'}
                              className="p-1.5 text-slate-600 hover:text-indigo-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>

                            {canModify && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditQuestion(q)}
                                  title="Edit question"
                                  className="p-1.5 text-slate-600 hover:text-indigo-900 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDuplicateQuestion(q)}
                                  title="Duplicate question"
                                  className="p-1.5 text-slate-600 hover:text-indigo-900 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                                >
                                  <CopyPlus className="w-3.5 h-3.5" />
                                </button>

                                {confirmDeleteId === q.id ? (
                                  <div className="inline-flex items-center gap-1 ml-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        deleteQuestion(q.id);
                                        setConfirmDeleteId(null);
                                      }}
                                      className="px-2 py-1 text-[11px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-700 cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-1.5 py-1 text-[11px] font-medium bg-slate-200 text-slate-700 rounded hover:bg-slate-300 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(q.id)}
                                    title="Delete question"
                                    className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Expanded Clinical Stem, Options & Metadata Row */}
                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={9} className="px-6 py-4">
                            <div className="space-y-3 max-w-4xl">
                              <div className="text-sm font-medium text-slate-950 leading-relaxed">
                                {q.stem}
                              </div>

                              {meta.answerMode === 'text' ? (
                                <div className="text-xs text-slate-800 bg-white border border-slate-200 rounded-lg p-3">
                                  <span className="font-semibold">Model Answer: </span>
                                  {q.modelAnswer || 'Not provided'}
                                </div>
                              ) : (
                                <div className="space-y-1.5">
                                  {q.options.map((opt, idx) => {
                                    const letter = String.fromCharCode(97 + idx);
                                    return (
                                      <div
                                        key={opt.id}
                                        className={`flex items-start justify-between gap-4 px-3 py-2 rounded-lg text-xs ${
                                          opt.isCorrect
                                            ? 'bg-emerald-50 text-emerald-950 font-medium'
                                            : 'bg-white text-slate-700 border border-slate-200/80'
                                        }`}
                                      >
                                        <div>
                                          <span className="font-mono font-semibold mr-2">
                                            {letter})
                                          </span>
                                          {opt.text}
                                        </div>
                                        <span
                                          className={`font-mono font-semibold shrink-0 ${
                                            opt.isCorrect ? 'text-emerald-700' : 'text-slate-400'
                                          }`}
                                        >
                                          {meta.answerMode === 'single'
                                            ? opt.isCorrect
                                              ? 'BEST ANSWER'
                                              : ''
                                            : opt.isCorrect
                                              ? 'TRUE'
                                              : 'FALSE'}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                                <span>
                                  Usage History:{' '}
                                  <strong className="text-slate-700 font-medium">
                                    {q.usageHistory.length > 0
                                      ? q.usageHistory.join(' · ')
                                      : 'Never used'}
                                  </strong>
                                </span>
                                {q.keywords.length > 0 && (
                                  <span>Keywords: {q.keywords.join(', ')}</span>
                                )}
                                <span>Author: {q.createdBy}</span>
                                <span className="font-mono tabular-nums">
                                  Updated: {new Date(q.updatedAt).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
