import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AppStateData,
  AuditActionType,
  AuditLogEntry,
  ExamRecord,
  Question,
  QuestionTypeConfig,
  Subject,
  UserAccount,
} from '../types';
import { createInitialSeedState } from '../data/seedData';

const STORAGE_KEY = 'bcps_qbank_state_v1';

interface AppContextValue {
  state: AppStateData;
  currentUser: UserAccount;
  allowedSubjects: Subject[];
  scopedQuestions: Question[];
  scopedArchives: ExamRecord[];
  switchUser: (userId: string) => void;
  loginWithCredentials: (username: string, password: string) => { ok: boolean; error?: string };
  addQuestion: (question: Omit<Question, 'id' | 'code' | 'createdAt' | 'updatedAt' | 'createdBy'> & { code?: string }) => Question;
  updateQuestion: (id: string, updates: Partial<Question>) => void;
  deleteQuestion: (id: string) => void;
  bulkDeleteQuestions: (ids: string[]) => void;
  bulkUpdateQuestionsTaxonomy: (ids: string[], subjectId: string, topicId: string, subTopicId: string) => void;
  bulkImportQuestions: (items: Array<Omit<Question, 'id' | 'code' | 'createdAt' | 'updatedAt' | 'createdBy'> & { code?: string }>) => number;
  addQuestionType: (config: Omit<QuestionTypeConfig, 'id'>) => void;
  deleteQuestionType: (id: string) => { ok: boolean; error?: string };
  addSubject: (name: string, code: string) => void;
  deleteSubject: (subjectId: string) => { ok: boolean; error?: string };
  addTopic: (subjectId: string, name: string) => void;
  deleteTopic: (subjectId: string, topicId: string) => void;
  addSubTopic: (subjectId: string, topicId: string, name: string) => void;
  deleteSubTopic: (subjectId: string, topicId: string, subTopicId: string) => void;
  addUser: (user: Omit<UserAccount, 'id' | 'createdAt'>) => UserAccount;
  updateUser: (id: string, updates: Partial<UserAccount>) => void;
  finalizeExam: (exam: Omit<ExamRecord, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'status'>) => ExamRecord;
  logAction: (actionType: AuditActionType, details: string) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadState(): AppStateData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSeedState();
    const parsed = JSON.parse(raw) as AppStateData;
    if (!parsed || !Array.isArray(parsed.questions) || !Array.isArray(parsed.users)) {
      return createInitialSeedState();
    }
    return parsed;
  } catch {
    return createInitialSeedState();
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppStateData>(() => loadState());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [state]);

  const currentUser = useMemo(() => {
    return state.users.find((u) => u.id === state.currentUserId) ?? state.users[0];
  }, [state.users, state.currentUserId]);

  const allowedSubjects = useMemo(() => {
    if (currentUser.role === 'admin' || currentUser.role === 'operator') {
      return state.subjects;
    }
    if (currentUser.assignedSubjectIds === 'ALL') {
      return state.subjects;
    }
    const allowedSet = new Set(currentUser.assignedSubjectIds);
    return state.subjects.filter((s) => allowedSet.has(s.id));
  }, [currentUser, state.subjects]);

  const scopedQuestions = useMemo(() => {
    if (currentUser.role !== 'moderator' || currentUser.assignedSubjectIds === 'ALL') {
      return state.questions;
    }
    const allowedSet = new Set(currentUser.assignedSubjectIds);
    return state.questions.filter((q) => allowedSet.has(q.subjectId));
  }, [currentUser, state.questions]);

  const scopedArchives = useMemo(() => {
    if (currentUser.role !== 'moderator' || currentUser.assignedSubjectIds === 'ALL') {
      return state.examArchives;
    }
    const allowedSet = new Set(currentUser.assignedSubjectIds);
    return state.examArchives.filter((ex) =>
      ex.subjectIds.some((sid) => allowedSet.has(sid))
    );
  }, [currentUser, state.examArchives]);

  const appendLog = (
    prev: AppStateData,
    actionType: AuditActionType,
    details: string,
    actorOverride?: UserAccount
  ): AuditLogEntry[] => {
    const actor = actorOverride ?? prev.users.find((u) => u.id === prev.currentUserId) ?? prev.users[0];
    const entry: AuditLogEntry = {
      id: makeId('log'),
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      actionType,
      details,
      timestamp: new Date().toISOString(),
    };
    return [entry, ...prev.auditLogs].slice(0, 300);
  };

  const logAction = (actionType: AuditActionType, details: string) => {
    setState((prev) => ({
      ...prev,
      auditLogs: appendLog(prev, actionType, details),
    }));
  };

  const switchUser = (userId: string) => {
    setState((prev) => {
      const target = prev.users.find((u) => u.id === userId);
      if (!target) return prev;
      const scopeLabel =
        target.role === 'moderator'
          ? target.assignedSubjectIds === 'ALL'
            ? 'All Subjects'
            : prev.subjects
                .filter((s) => target.assignedSubjectIds.includes(s.id))
                .map((s) => s.name)
                .join(', ')
          : target.role.toUpperCase();
      return {
        ...prev,
        currentUserId: target.id,
        auditLogs: appendLog(
          prev,
          'LOGIN_SWITCH',
          `Switched active session to ${target.name} (${target.role} — ${scopeLabel}).`,
          target
        ),
      };
    });
  };

  const loginWithCredentials = (username: string, password: string) => {
    const target = state.users.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.password === password
    );
    if (!target) {
      return { ok: false, error: 'Invalid username or password.' };
    }
    if (!target.active) {
      return { ok: false, error: 'This account is currently deactivated.' };
    }
    switchUser(target.id);
    return { ok: true };
  };

  const generateQuestionCode = (prev: AppStateData, subjectId: string, typeId: string, offset = 0): string => {
    const subj = prev.subjects.find((s) => s.id === subjectId);
    const qType = prev.questionTypes.find((t) => t.id === typeId);
    const seq = String(prev.questions.length + 1 + offset).padStart(3, '0');
    return `${subj?.code ?? 'GEN'}-${qType?.code ?? 'Q'}-${seq}`;
  };

  const addQuestion: AppContextValue['addQuestion'] = (input) => {
    const now = new Date().toISOString();
    const newId = makeId('q');
    let createdRecord!: Question;

    setState((prev) => {
      const code = input.code?.trim() || generateQuestionCode(prev, input.subjectId, input.typeId);
      const actor = prev.users.find((u) => u.id === prev.currentUserId) ?? prev.users[0];
      const subj = prev.subjects.find((s) => s.id === input.subjectId);
      createdRecord = {
        ...input,
        id: newId,
        code,
        createdBy: actor.name,
        createdAt: now,
        updatedAt: now,
      };
      return {
        ...prev,
        questions: [createdRecord, ...prev.questions],
        auditLogs: appendLog(
          prev,
          'QUESTION_ADDED',
          `Added question ${code} in ${subj?.name ?? 'Unknown Subject'}.`
        ),
      };
    });

    return createdRecord;
  };

  const updateQuestion = (id: string, updates: Partial<Question>) => {
    setState((prev) => {
      const existing = prev.questions.find((q) => q.id === id);
      if (!existing) return prev;
      const now = new Date().toISOString();
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === id ? { ...q, ...updates, updatedAt: now } : q
        ),
        auditLogs: appendLog(
          prev,
          'QUESTION_EDITED',
          `Updated question ${existing.code} (${updates.stem ? 'stem & metadata modified' : 'metadata updated'}).`
        ),
      };
    });
  };

  const deleteQuestion = (id: string) => {
    setState((prev) => {
      const existing = prev.questions.find((q) => q.id === id);
      if (!existing) return prev;
      return {
        ...prev,
        questions: prev.questions.filter((q) => q.id !== id),
        auditLogs: appendLog(
          prev,
          'QUESTION_DELETED',
          `Removed question ${existing.code} from the question bank.`
        ),
      };
    });
  };

  const bulkDeleteQuestions = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    setState((prev) => {
      const removed = prev.questions.filter((q) => idSet.has(q.id));
      if (removed.length === 0) return prev;
      return {
        ...prev,
        questions: prev.questions.filter((q) => !idSet.has(q.id)),
        auditLogs: appendLog(
          prev,
          'QUESTION_DELETED',
          `Bulk deleted ${removed.length} question(s): ${removed
            .slice(0, 5)
            .map((q) => q.code)
            .join(', ')}${removed.length > 5 ? ` and ${removed.length - 5} more` : ''}.`
        ),
      };
    });
  };

  const bulkUpdateQuestionsTaxonomy = (
    ids: string[],
    subjectId: string,
    topicId: string,
    subTopicId: string
  ) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const now = new Date().toISOString();
    setState((prev) => {
      const subj = prev.subjects.find((s) => s.id === subjectId);
      const topic = subj?.topics.find((t) => t.id === topicId);
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          idSet.has(q.id)
            ? { ...q, subjectId, topicId, subTopicId, updatedAt: now }
            : q
        ),
        auditLogs: appendLog(
          prev,
          'QUESTION_EDITED',
          `Bulk reassigned ${ids.length} question(s) to ${subj?.name ?? 'Subject'}${topic ? ` / ${topic.name}` : ''}.`
        ),
      };
    });
  };

  const bulkImportQuestions: AppContextValue['bulkImportQuestions'] = (items) => {
    if (items.length === 0) return 0;
    const now = new Date().toISOString();
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId) ?? prev.users[0];
      const newQuestions: Question[] = items.map((item, idx) => ({
        ...item,
        id: makeId('q'),
        code: item.code?.trim() || generateQuestionCode(prev, item.subjectId, item.typeId, idx),
        createdBy: actor.name,
        createdAt: now,
        updatedAt: now,
      }));
      return {
        ...prev,
        questions: [...newQuestions, ...prev.questions],
        auditLogs: appendLog(
          prev,
          'BULK_IMPORT',
          `Bulk imported ${newQuestions.length} question(s) into the question bank.`
        ),
      };
    });
    return items.length;
  };

  const addQuestionType: AppContextValue['addQuestionType'] = (config) => {
    setState((prev) => {
      const newType: QuestionTypeConfig = {
        ...config,
        id: makeId('type'),
        code: config.code.trim().toUpperCase(),
      };
      return {
        ...prev,
        questionTypes: [...prev.questionTypes, newType],
        auditLogs: appendLog(
          prev,
          'CONFIG_UPDATED',
          `Created dynamic question type "${newType.code} — ${newType.name}" (${newType.answerMode}).`
        ),
      };
    });
  };

  const deleteQuestionType = (id: string) => {
    const target = state.questionTypes.find((t) => t.id === id);
    if (!target) return { ok: false, error: 'Question type not found.' };
    if (target.isSystem) return { ok: false, error: 'Core system types (SBA / MTF) cannot be deleted.' };
    const inUse = state.questions.some((q) => q.typeId === id);
    if (inUse) {
      return { ok: false, error: 'Cannot delete a question type that is currently referenced by existing questions.' };
    }
    setState((prev) => ({
      ...prev,
      questionTypes: prev.questionTypes.filter((t) => t.id !== id),
      auditLogs: appendLog(prev, 'CONFIG_UPDATED', `Deleted custom question type "${target.code}".`),
    }));
    return { ok: true };
  };

  const addSubject = (name: string, code: string) => {
    const cleanName = name.trim();
    const cleanCode = code.trim().toUpperCase() || cleanName.slice(0, 3).toUpperCase();
    if (!cleanName) return;
    setState((prev) => ({
      ...prev,
      subjects: [
        ...prev.subjects,
        { id: makeId('subj'), code: cleanCode, name: cleanName, topics: [] },
      ],
      auditLogs: appendLog(prev, 'CONFIG_UPDATED', `Added new subject "${cleanName}" (${cleanCode}).`),
    }));
  };

  const deleteSubject = (subjectId: string) => {
    const subj = state.subjects.find((s) => s.id === subjectId);
    if (!subj) return { ok: false, error: 'Subject not found.' };
    if (state.questions.some((q) => q.subjectId === subjectId)) {
      return { ok: false, error: 'Cannot delete subject while questions belong to it.' };
    }
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== subjectId),
      auditLogs: appendLog(prev, 'CONFIG_UPDATED', `Removed subject "${subj.name}".`),
    }));
    return { ok: true };
  };

  const addTopic = (subjectId: string, name: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    setState((prev) => {
      const subj = prev.subjects.find((s) => s.id === subjectId);
      return {
        ...prev,
        subjects: prev.subjects.map((s) =>
          s.id === subjectId
            ? { ...s, topics: [...s.topics, { id: makeId('top'), name: cleanName, subTopics: [] }] }
            : s
        ),
        auditLogs: appendLog(
          prev,
          'CONFIG_UPDATED',
          `Added topic "${cleanName}" under ${subj?.name ?? 'Subject'}.`
        ),
      };
    });
  };

  const deleteTopic = (subjectId: string, topicId: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId
          ? { ...s, topics: s.topics.filter((t) => t.id !== topicId) }
          : s
      ),
      auditLogs: appendLog(prev, 'CONFIG_UPDATED', `Removed a topic from taxonomy.`),
    }));
  };

  const addSubTopic = (subjectId: string, topicId: string, name: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              topics: s.topics.map((t) =>
                t.id === topicId
                  ? { ...t, subTopics: [...t.subTopics, { id: makeId('sub'), name: cleanName }] }
                  : t
              ),
            }
          : s
      ),
      auditLogs: appendLog(prev, 'CONFIG_UPDATED', `Added sub-topic "${cleanName}".`),
    }));
  };

  const deleteSubTopic = (subjectId: string, topicId: string, subTopicId: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              topics: s.topics.map((t) =>
                t.id === topicId
                  ? { ...t, subTopics: t.subTopics.filter((st) => st.id !== subTopicId) }
                  : t
              ),
            }
          : s
      ),
      auditLogs: appendLog(prev, 'CONFIG_UPDATED', `Removed a sub-topic from taxonomy.`),
    }));
  };

  const addUser: AppContextValue['addUser'] = (userInput) => {
    const newUser: UserAccount = {
      ...userInput,
      id: makeId('usr'),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => {
      const scopeSummary =
        newUser.role === 'moderator'
          ? newUser.assignedSubjectIds === 'ALL'
            ? 'All Subjects'
            : prev.subjects
                .filter((s) => newUser.assignedSubjectIds.includes(s.id))
                .map((s) => s.name)
                .join(', ')
          : newUser.role;
      return {
        ...prev,
        users: [...prev.users, newUser],
        auditLogs: appendLog(
          prev,
          newUser.role === 'moderator' ? 'MODERATOR_ASSIGNED' : 'USER_UPDATED',
          `Created ${newUser.role} account for ${newUser.name} (${newUser.username}) with scope: ${scopeSummary}.`
        ),
      };
    });
    return newUser;
  };

  const updateUser = (id: string, updates: Partial<UserAccount>) => {
    setState((prev) => {
      const target = prev.users.find((u) => u.id === id);
      if (!target) return prev;
      return {
        ...prev,
        users: prev.users.map((u) => (u.id === id ? { ...u, ...updates } : u)),
        auditLogs: appendLog(
          prev,
          target.role === 'moderator' ? 'MODERATOR_ASSIGNED' : 'USER_UPDATED',
          `Updated account & permissions for ${target.name} (${target.username}).`
        ),
      };
    });
  };

  const finalizeExam: AppContextValue['finalizeExam'] = (examInput) => {
    const now = new Date().toISOString();
    const record: ExamRecord = {
      ...examInput,
      id: makeId('exam'),
      createdBy: currentUser.id,
      createdByName: currentUser.name,
      createdAt: now,
      status: 'Finalized',
    };

    const usageStamp = `${examInput.session.trim()} - ${examInput.title.trim()}`;
    const usedIds = new Set(examInput.selectedQuestionIds);

    setState((prev) => ({
      ...prev,
      examArchives: [record, ...prev.examArchives],
      questions: prev.questions.map((q) => {
        if (!usedIds.has(q.id)) return q;
        const alreadyLogged = q.usageHistory.includes(usageStamp);
        return alreadyLogged
          ? q
          : { ...q, usageHistory: [usageStamp, ...q.usageHistory], updatedAt: now };
      }),
      auditLogs: appendLog(
        prev,
        'EXAM_ARCHIVED',
        `Finalized & archived "${record.title}" (${record.session}) — ${record.selectedQuestionIds.length} questions across ${record.sets.length} shuffled sets. Usage history updated.`
      ),
    }));

    return record;
  };

  const resetDemoData = () => {
    const fresh = createInitialSeedState();
    const resetLog: AuditLogEntry = {
      id: makeId('log'),
      userId: fresh.users[0].id,
      userName: fresh.users[0].name,
      userRole: fresh.users[0].role,
      actionType: 'SYSTEM_RESET',
      details: 'Reset all Question Bank, Taxonomy, Archive, and User data to initial BCPS demo seed (25 questions).',
      timestamp: new Date().toISOString(),
    };
    fresh.auditLogs = [resetLog, ...fresh.auditLogs];
    setState(fresh);
  };

  const value: AppContextValue = {
    state,
    currentUser,
    allowedSubjects,
    scopedQuestions,
    scopedArchives,
    switchUser,
    loginWithCredentials,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    bulkDeleteQuestions,
    bulkUpdateQuestionsTaxonomy,
    bulkImportQuestions,
    addQuestionType,
    deleteQuestionType,
    addSubject,
    deleteSubject,
    addTopic,
    deleteTopic,
    addSubTopic,
    deleteSubTopic,
    addUser,
    updateUser,
    finalizeExam,
    logAction,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
