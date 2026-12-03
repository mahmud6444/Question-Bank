export type Role = 'admin' | 'moderator' | 'operator';

export type AnswerMode = 'single' | 'multi_tf' | 'text';

export interface QuestionTypeConfig {
  id: string;
  code: string;
  name: string;
  answerMode: AnswerMode;
  defaultOptionCount: number;
  minOptions: number;
  maxOptions: number;
  description: string;
  isSystem?: boolean;
}

export interface SubTopic {
  id: string;
  name: string;
}

export interface Topic {
  id: string;
  name: string;
  subTopics: SubTopic[];
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  topics: Topic[];
}

export interface QuestionOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface Question {
  id: string;
  code: string;
  typeId: string;
  stem: string;
  options: QuestionOption[];
  modelAnswer?: string;
  subjectId: string;
  topicId: string;
  subTopicId: string;
  keywords: string[];
  facilityIndex: number; // 0.00 to 1.00
  discriminationIndex: number; // -1.00 to 1.00
  rho: number; // -1.00 to 1.00
  usageHistory: string[]; // e.g., ["Jan 2025 - FCPS Part 1", "Jul 2024 - Midterm"]
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  password: string;
  email: string;
  role: Role;
  assignedSubjectIds: string[] | 'ALL';
  department: string;
  active: boolean;
  createdAt: string;
}

export interface ShuffledOption {
  originalOptionId: string;
  letter: string; // 'a', 'b', 'c', 'd', 'e', ...
  text: string;
  isCorrect: boolean;
}

export interface ShuffledQuestionItem {
  questionId: string;
  originalCode: string;
  typeId: string;
  typeCode: string;
  typeName: string;
  answerMode: AnswerMode;
  number: number; // 1-indexed sequence in this set
  stem: string;
  options: ShuffledOption[];
  modelAnswer?: string;
  subjectName: string;
  topicName: string;
}

export interface AnswerKeyEntry {
  number: number;
  questionId: string;
  originalCode: string;
  typeCode: string;
  answerMode: AnswerMode;
  correctSummary: string; // e.g. "C" for SBA, "a:T  b:F  c:T  d:T  e:F" for MTF
  branchMap?: Array<{ letter: string; isTrue: boolean }>;
}

export interface ExamSet {
  setLabel: string; // "Set A", "Set B", etc.
  questions: ShuffledQuestionItem[];
  answerKey: AnswerKeyEntry[];
}

export interface ExamRecord {
  id: string;
  title: string;
  session: string; // e.g., "Jan 2027"
  subjectIds: string[];
  totalQuota: number;
  typeQuotas: Record<string, number>;
  selectedQuestionIds: string[];
  sets: ExamSet[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
  status: 'Finalized';
}

export type AuditActionType =
  | 'LOGIN_SWITCH'
  | 'QUESTION_ADDED'
  | 'QUESTION_EDITED'
  | 'QUESTION_DELETED'
  | 'BULK_IMPORT'
  | 'CONFIG_UPDATED'
  | 'MODERATOR_ASSIGNED'
  | 'USER_UPDATED'
  | 'EXAM_CREATED'
  | 'SETS_GENERATED'
  | 'EXAM_EXPORTED'
  | 'EXAM_ARCHIVED'
  | 'SYSTEM_RESET';

export interface AuditLogEntry {
  id: string;
  userId: string;
  userName: string;
  userRole: Role;
  actionType: AuditActionType;
  details: string;
  timestamp: string;
}

export type ActiveRoute =
  | 'dashboard'
  | 'question-bank'
  | 'question-form'
  | 'bulk-import'
  | 'exam-builder'
  | 'exam-archive'
  | 'configuration'
  | 'users'
  | 'audit-log';

export interface AppStateData {
  users: UserAccount[];
  currentUserId: string;
  questionTypes: QuestionTypeConfig[];
  subjects: Subject[];
  questions: Question[];
  examArchives: ExamRecord[];
  auditLogs: AuditLogEntry[];
}
