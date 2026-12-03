import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  BookOpen,
  ChevronDown,
  ClipboardList,
  FilePlus2,
  KeyRound,
  LayoutDashboard,
  Menu,
  Sliders,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ActiveRoute, Question, Role } from './types';
import { DashboardView } from './components/DashboardView';
import { QuestionBankView } from './components/QuestionBankView';
import { QuestionFormView } from './components/QuestionFormView';
import { BulkImportView } from './components/BulkImportView';
import { ExamBuilderWizard } from './components/ExamBuilderWizard';
import { ExamArchiveView } from './components/ExamArchiveView';
import { ConfigView } from './components/ConfigView';
import { UsersView } from './components/UsersView';
import { AuditLogView } from './components/AuditLogView';

interface NavItem {
  id: ActiveRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'moderator', 'operator'] },
  { id: 'exam-builder', label: 'Exam Builder Wizard', icon: ClipboardList, roles: ['moderator'] },
  { id: 'question-bank', label: 'Question Bank', icon: BookOpen, roles: ['admin', 'moderator', 'operator'] },
  { id: 'question-form', label: 'Add Question', icon: FilePlus2, roles: ['admin', 'operator'] },
  { id: 'bulk-import', label: 'Bulk Import', icon: Upload, roles: ['admin', 'operator'] },
  { id: 'exam-archive', label: 'Exam Archive', icon: Archive, roles: ['admin', 'moderator'] },
  { id: 'configuration', label: 'Dynamic Configuration', icon: Sliders, roles: ['admin'] },
  { id: 'users', label: 'Users & Moderators', icon: Users, roles: ['admin'] },
  { id: 'audit-log', label: 'Activity & Audit Log', icon: Activity, roles: ['admin'] },
];

const ROUTE_TITLES: Record<ActiveRoute, string> = {
  dashboard: 'Dashboard',
  'question-bank': 'Question Bank',
  'question-form': 'Question Authoring',
  'bulk-import': 'Bulk Import',
  'exam-builder': 'Exam Builder Wizard',
  'exam-archive': 'Exam Archive',
  configuration: 'Dynamic Configuration',
  users: 'Users & Moderators',
  'audit-log': 'Activity & Audit Log',
};

const AppShell: React.FC = () => {
  const { state, currentUser, allowedSubjects, switchUser, loginWithCredentials } = useApp();

  const [activeRoute, setActiveRoute] = useState<ActiveRoute>('dashboard');
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);

  // Optional Credential Sign-in Modal for verifying generated moderator credentials
  const [credModalOpen, setCredModalOpen] = useState(false);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginErr, setLoginErr] = useState<string | null>(null);

  const allowedNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(currentUser.role)),
    [currentUser.role]
  );

  // Enforce strict RBAC route guarding whenever active role switches
  useEffect(() => {
    const isAllowed = allowedNavItems.some((item) => item.id === activeRoute);
    if (!isAllowed) {
      setActiveRoute(currentUser.role === 'moderator' ? 'exam-builder' : 'dashboard');
      setEditingQuestion(null);
    }
  }, [allowedNavItems, activeRoute, currentUser.role]);

  const navigateTo = (route: ActiveRoute) => {
    if (route !== 'question-form') {
      setEditingQuestion(null);
    }
    setActiveRoute(route);
    setMobileMenuOpen(false);
  };

  const getUserRoleLabel = (uId: string) => {
    const u = state.users.find((x) => x.id === uId);
    if (!u) return '';
    if (u.role === 'admin') return 'Admin';
    if (u.role === 'operator') return 'Data Operator';
    if (u.assignedSubjectIds === 'ALL') return 'Moderator — All Subjects';
    const names = state.subjects
      .filter((s) => u.assignedSubjectIds.includes(s.id))
      .map((s) => s.name)
      .join(', ');
    return `Moderator — ${names || 'Unassigned'}`;
  };

  const handleCredentialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr(null);
    const res = loginWithCredentials(loginUser, loginPass);
    if (!res.ok) {
      setLoginErr(res.error ?? 'Authentication failed.');
      return;
    }
    setCredModalOpen(false);
    setLoginUser('');
    setLoginPass('');
  };

  const renderActiveView = () => {
    switch (activeRoute) {
      case 'dashboard':
        return <DashboardView onNavigate={navigateTo} />;
      case 'question-bank':
        return (
          <QuestionBankView
            onCreateNew={() => {
              setEditingQuestion(null);
              setActiveRoute('question-form');
            }}
            onEditQuestion={(q) => {
              setEditingQuestion(q);
              setActiveRoute('question-form');
            }}
          />
        );
      case 'question-form':
        return (
          <QuestionFormView
            editingQuestion={editingQuestion}
            onDone={() => {
              setEditingQuestion(null);
              setActiveRoute('question-bank');
            }}
          />
        );
      case 'bulk-import':
        return <BulkImportView onImportComplete={() => navigateTo('question-bank')} />;
      case 'exam-builder':
        return <ExamBuilderWizard onOpenArchive={() => navigateTo('exam-archive')} />;
      case 'exam-archive':
        return <ExamArchiveView />;
      case 'configuration':
        return <ConfigView />;
      case 'users':
        return <UsersView />;
      case 'audit-log':
        return <AuditLogView />;
      default:
        return <DashboardView onNavigate={navigateTo} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="no-print fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
        />
      )}

      {/* Left Role-Based Sidebar */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-[264px] shrink-0 bg-slate-950 text-slate-200 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Institutional Brand Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white font-display font-bold text-xs flex items-center justify-center tracking-tight shrink-0">
              BCPS
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white tracking-tight truncate">
                BCPS Exam System
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Question Bank & Board
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role-Filtered Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
          <div className="px-3 pb-2 text-[11px] font-medium text-slate-400">
            {currentUser.role === 'admin'
              ? 'Administration Menu'
              : currentUser.role === 'moderator'
                ? 'Moderator Workspace'
                : 'Operator Workspace'}
          </div>
          {allowedNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Session Footer inside Sidebar */}
        <div className="p-4 border-t border-slate-800 space-y-3 shrink-0 bg-slate-900/50">
          <div>
            <div className="text-xs font-semibold text-white truncate">{currentUser.name}</div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              {getUserRoleLabel(currentUser.id)}
            </div>
            {currentUser.role === 'moderator' && (
              <div className="text-[11px] text-indigo-300 mt-1 font-mono truncate">
                Scope:{' '}
                {currentUser.assignedSubjectIds === 'ALL'
                  ? 'All Subjects'
                  : allowedSubjects.map((s) => s.code).join(', ')}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setLoginErr(null);
              setCredModalOpen(true);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Sign In with Credentials
          </button>
        </div>
      </aside>

      {/* Right Main Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="no-print sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Mobile menu toggle + Contextual Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-950 rounded-lg"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">BCPS</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {ROUTE_TITLES[activeRoute]}
              </span>
            </div>
          </div>

          {/* Right: Quick Role Switcher Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setRoleDropdownOpen((o) => !o)}
              className="inline-flex items-center gap-2.5 px-3.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="text-slate-500 hidden md:inline">Quick Role Switcher:</span>
              <span className="font-semibold text-indigo-950">
                {getUserRoleLabel(currentUser.id)}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>

            {roleDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setRoleDropdownOpen(false)}
                />
                <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-2 overflow-hidden">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <div className="text-xs font-semibold text-slate-900">
                      Instant Demo Role Switcher
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Switch accounts to verify RBAC permissions & subject scoping
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {state.users
                      .filter((u) => u.active)
                      .map((u) => {
                        const isCurrent = u.id === currentUser.id;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              switchUser(u.id);
                              setRoleDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer ${
                              isCurrent ? 'bg-indigo-50/80' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-950">
                                {getUserRoleLabel(u.id)}
                              </span>
                              {isCurrent && (
                                <span className="text-[11px] font-semibold text-indigo-800">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {u.name} · <span className="font-mono">{u.username}</span>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {renderActiveView()}
        </main>
      </div>

      {/* Credential Login Modal */}
      {credModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-950">
                Sign In with Account Credentials
              </h2>
              <button
                type="button"
                onClick={() => setCredModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCredentialSubmit} className="p-6 space-y-4">
              {loginErr && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs font-medium text-rose-900">
                  {loginErr}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  placeholder="e.g., mod.pediatrics"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1 font-mono">
                <div className="font-sans font-semibold text-slate-700">Demo Credentials:</div>
                <div>admin.bcps / BCPS#Admin2026</div>
                <div>mod.pediatrics / BCPS#Ped2026</div>
                <div>mod.surgery / BCPS#Sur2026</div>
                <div>mod.chief / BCPS#Chief2026</div>
                <div>op.qbank / BCPS#Op2026</div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCredModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
