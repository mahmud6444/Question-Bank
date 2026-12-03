import React, { useMemo } from 'react';
import {
  Archive,
  ArrowRight,
  BookOpen,
  ClipboardList,
  FilePlus2,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ActiveRoute } from '../types';

interface DashboardViewProps {
  onNavigate: (route: ActiveRoute) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { state, currentUser, allowedSubjects, scopedQuestions, scopedArchives } = useApp();

  const stats = useMemo(() => {
    const total = scopedQuestions.length;
    const unused = scopedQuestions.filter((q) => q.usageHistory.length === 0).length;
    const avgFI =
      total > 0
        ? scopedQuestions.reduce((acc, q) => acc + q.facilityIndex, 0) / total
        : 0;
    const avgDI =
      total > 0
        ? scopedQuestions.reduce((acc, q) => acc + q.discriminationIndex, 0) / total
        : 0;
    const sbaCount = scopedQuestions.filter((q) => {
      const t = state.questionTypes.find((qt) => qt.id === q.typeId);
      return t?.code === 'SBA';
    }).length;
    const mtfCount = scopedQuestions.filter((q) => {
      const t = state.questionTypes.find((qt) => qt.id === q.typeId);
      return t?.code === 'MTF';
    }).length;

    return { total, unused, avgFI, avgDI, sbaCount, mtfCount };
  }, [scopedQuestions, state.questionTypes]);

  const subjectBreakdown = useMemo(() => {
    return allowedSubjects.map((subj) => {
      const qs = scopedQuestions.filter((q) => q.subjectId === subj.id);
      const unused = qs.filter((q) => q.usageHistory.length === 0).length;
      const sba = qs.filter((q) => q.typeId === 'type-sba').length;
      const mtf = qs.filter((q) => q.typeId === 'type-mtf').length;
      const other = qs.length - sba - mtf;
      const avgDI =
        qs.length > 0
          ? qs.reduce((sum, q) => sum + q.discriminationIndex, 0) / qs.length
          : 0;
      return {
        subject: subj,
        total: qs.length,
        unused,
        sba,
        mtf,
        other,
        avgDI,
      };
    });
  }, [allowedSubjects, scopedQuestions]);

  const roleScopeDescription = useMemo(() => {
    if (currentUser.role === 'admin') {
      return 'Full administrative access across question bank, taxonomy, moderator accounts, exam archives, and audit logs.';
    }
    if (currentUser.role === 'operator') {
      return 'Focused data entry workspace for authoring questions, checking duplicates, and bulk CSV/JSON imports.';
    }
    if (currentUser.assignedSubjectIds === 'ALL') {
      return 'Chief Moderation Board access across all academic subjects for exam construction, double shuffling, and archival.';
    }
    return `Restricted subject moderation scope: ${allowedSubjects.map((s) => s.name).join(', ')}.`;
  }, [currentUser, allowedSubjects]);

  return (
    <div className="space-y-8">
      {/* Header Summary Band */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div>
          <p className="text-xs font-medium text-indigo-800">
            {currentUser.department} · {currentUser.role === 'admin' ? 'System Administrator' : currentUser.role === 'moderator' ? 'Academic Moderator' : 'Data Entry Operator'}
          </p>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight mt-1">
            Welcome, {currentUser.name}
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
            {roleScopeDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {currentUser.role === 'moderator' && (
            <button
              onClick={() => onNavigate('exam-builder')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4" />
              Launch Exam Builder
            </button>
          )}
          {(currentUser.role === 'admin' || currentUser.role === 'operator') && (
            <>
              <button
                onClick={() => onNavigate('question-form')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                Add Question
              </button>
              <button
                onClick={() => onNavigate('bulk-import')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Bulk Import
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Accessible Question Bank</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold font-mono tabular-nums text-slate-950">
              {stats.total}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              SBA {stats.sbaCount} · MTF {stats.mtfCount}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Across {allowedSubjects.length} {allowedSubjects.length === 1 ? 'subject' : 'subjects'} in scope
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Fresh / Unused Items</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold font-mono tabular-nums text-emerald-700">
              {stats.unused}
            </span>
            <span className="text-xs font-mono tabular-nums text-emerald-700">
              {stats.total > 0 ? Math.round((stats.unused / stats.total) * 100) : 0}% bank fresh
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">Never deployed in archived exams</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Mean Psychometrics (FI / DI)</p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold font-mono tabular-nums text-slate-950">
              {stats.avgFI.toFixed(2)}
            </span>
            <span className="text-xs font-mono tabular-nums text-indigo-800">
              DI {stats.avgDI.toFixed(2)}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Optimal target: FI 0.30–0.75 · DI &ge; 0.30
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {currentUser.role === 'operator' ? 'Active Question Schemas' : 'Finalized Exam Archives'}
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold font-mono tabular-nums text-slate-950">
              {currentUser.role === 'operator'
                ? state.questionTypes.length
                : scopedArchives.length}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {currentUser.role === 'operator'
                ? state.questionTypes.map((t) => t.code).join(' · ')
                : `${scopedArchives.reduce((sum, e) => sum + e.sets.length, 0)} sets stored`}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {currentUser.role === 'operator'
              ? 'Configured dynamically by Admin'
              : 'Ready for Word & Print/PDF re-export'}
          </p>
        </div>
      </div>

      {/* Subject Inventory Table + Contextual Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Subject Inventory & Readiness</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribution of bank items within your authorized faculty scope
              </p>
            </div>
            <button
              onClick={() => onNavigate('question-bank')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-800 hover:text-indigo-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse Bank
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="text-left px-6 py-3">Subject</th>
                  <th className="text-right px-4 py-3">Total</th>
                  <th className="text-right px-4 py-3">SBA</th>
                  <th className="text-right px-4 py-3">MTF</th>
                  <th className="text-right px-4 py-3">Unused</th>
                  <th className="text-right px-6 py-3">Avg DI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjectBreakdown.map((row) => (
                  <tr key={row.subject.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-3.5">
                      <div className="font-medium text-slate-900">{row.subject.name}</div>
                      <div className="text-xs text-slate-500">
                        {row.subject.code} · {row.subject.topics.length} topics
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.total}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {row.sba}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {row.mtf}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {row.unused}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {row.avgDI.toFixed(2)}
                    </td>
                  </tr>
                ))}
                {subjectBreakdown.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-sm text-slate-500">
                      No subjects assigned to this account.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Side Panel: Recent Activity or Recent Archives */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-950">
              {currentUser.role === 'admin'
                ? 'Recent Audit Activity'
                : currentUser.role === 'moderator'
                  ? 'Recent Archived Exams'
                  : 'Recently Entered Questions'}
            </h2>
            {currentUser.role === 'admin' && (
              <button
                onClick={() => onNavigate('audit-log')}
                className="text-xs font-medium text-indigo-800 hover:text-indigo-950 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View all
              </button>
            )}
            {currentUser.role === 'moderator' && (
              <button
                onClick={() => onNavigate('exam-archive')}
                className="text-xs font-medium text-indigo-800 hover:text-indigo-950 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open archive
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {currentUser.role === 'admin' &&
              state.auditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="px-6 py-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-800">{log.userName}</span>
                    <span className="font-mono tabular-nums">
                      {new Date(log.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{log.details}</p>
                </div>
              ))}

            {currentUser.role === 'moderator' &&
              (scopedArchives.length > 0 ? (
                scopedArchives.slice(0, 5).map((ex) => (
                  <div key={ex.id} className="px-6 py-4">
                    <div className="font-medium text-sm text-slate-900">{ex.title}</div>
                    <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                      {ex.session} · {ex.selectedQuestionIds.length} items · {ex.sets.length} sets
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-6 py-8 text-center text-sm text-slate-500">
                  No archived exams yet for your subject scope.
                </div>
              ))}

            {currentUser.role === 'operator' &&
              scopedQuestions.slice(0, 5).map((q) => (
                <div key={q.id} className="px-6 py-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono font-semibold text-indigo-900">{q.code}</span>
                    <span className="font-mono tabular-nums">
                      FI {q.facilityIndex.toFixed(2)} · DI {q.discriminationIndex.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 mt-1 line-clamp-2 leading-relaxed">
                    {q.stem}
                  </p>
                </div>
              ))}
          </div>

          {currentUser.role === 'admin' && (
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <button
                onClick={() => onNavigate('users')}
                className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-indigo-900 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                {state.users.length} Users
              </button>
              <button
                onClick={() => onNavigate('configuration')}
                className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-indigo-900 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Taxonomy & Types
              </button>
              <button
                onClick={() => onNavigate('exam-archive')}
                className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-indigo-900 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                Archives
              </button>
            </div>
          )}

          {currentUser.role !== 'admin' && (
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200">
              <button
                onClick={() => onNavigate('question-bank')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-800 hover:text-indigo-950 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Open Full Question Bank
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
