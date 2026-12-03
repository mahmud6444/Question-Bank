import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Role, UserAccount } from '../types';

function generateCredentialPair(fullName: string, role: Role) {
  const clean = fullName
    .toLowerCase()
    .replace(/prof\.|dr\.|mr\.|ms\./g, '')
    .replace(/[^a-z\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const slug = clean.length >= 2 ? `${clean[0][0]}.${clean[clean.length - 1]}` : clean[0] || 'faculty';
  const prefix = role === 'moderator' ? 'mod' : role === 'operator' ? 'op' : 'adm';
  const suffix = Math.floor(10 + Math.random() * 89);
  const username = `${prefix}.${slug}${suffix}`;
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
  let pw = 'BCPS#';
  for (let i = 0; i < 6; i++) {
    pw += chars[Math.floor(Math.random() * chars.length)];
  }
  return { username, password: pw };
}

export const UsersView: React.FC = () => {
  const { state, currentUser, addUser, updateUser, switchUser } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [role, setRole] = useState<Role>('moderator');
  const [allSubjectsScope, setAllSubjectsScope] = useState(false);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<string[]>(
    state.subjects[0] ? [state.subjects[0].id] : []
  );
  const [createdCreds, setCreatedCreds] = useState<UserAccount | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const toggleSubject = (id: string) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !email.trim()) {
      setFormError('Enter full name and institutional email address.');
      return;
    }
    if (role === 'moderator' && !allSubjectsScope && selectedSubjectIds.length === 0) {
      setFormError('Assign at least one Subject or select "All Subjects" for this Moderator.');
      return;
    }

    const { username, password } = generateCredentialPair(name, role);
    const created = addUser({
      name: name.trim(),
      email: email.trim(),
      department: department.trim() || (role === 'moderator' ? 'Academic Moderation Panel' : 'BCPS Staff'),
      role,
      username,
      password,
      assignedSubjectIds:
        role === 'moderator'
          ? allSubjectsScope
            ? 'ALL'
            : selectedSubjectIds
          : 'ALL',
      active: true,
    });

    setCreatedCreds(created);
    setName('');
    setEmail('');
    setDepartment('');
  };

  const handleCopyCreds = (user: UserAccount) => {
    const text = `BCPS Login Credentials\nName: ${user.name}\nRole: ${user.role}\nUsername: ${user.username}\nPassword: ${user.password}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(user.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getScopeLabel = (u: UserAccount) => {
    if (u.role === 'admin') return 'Full System Access';
    if (u.role === 'operator') return 'Data Entry (All Subjects)';
    if (u.assignedSubjectIds === 'ALL') return 'All Subjects';
    return state.subjects
      .filter((s) => u.assignedSubjectIds.includes(s.id))
      .map((s) => s.name)
      .join(', ');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-950 tracking-tight">
          Users & Moderator Management
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Provision faculty Moderators, Data Operators, and Administrators with strict subject-level access control and generated login credentials.
        </p>
      </div>

      {/* Provision New Account Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-indigo-800" />
          <h2 className="text-base font-semibold text-slate-950">
            Assign Moderator or Staff Account
          </h2>
        </div>

        {formError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs font-medium text-rose-900">
            {formError}
          </div>
        )}

        {createdCreds && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
                <KeyRound className="w-4 h-4 text-emerald-700" />
                Account Provisioned — Generated Credentials Ready
              </div>
              <div className="text-xs text-emerald-900 font-mono">
                User: <strong>{createdCreds.name}</strong> · Username:{' '}
                <strong>{createdCreds.username}</strong> · Password:{' '}
                <strong>{createdCreds.password}</strong>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyCreds(createdCreds)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {copiedId === createdCreds.id ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy Credentials
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => switchUser(createdCreds.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Test Login Now
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name & Title
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Prof. Dr. Farhana Begum"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Institutional Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="f.begum@bcps.edu.bd"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Department / Board
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Faculty of Medicine"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assigned Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-700"
              >
                <option value="moderator">Moderator (Exam Builder)</option>
                <option value="operator">Data Operator (Entry & Import)</option>
                <option value="admin">System Administrator</option>
              </select>
            </div>
          </div>

          {role === 'moderator' && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Moderator Subject Access Scope
                </span>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-indigo-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allSubjectsScope}
                    onChange={(e) => setAllSubjectsScope(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-900 focus:ring-indigo-700"
                  />
                  Grant &quot;All Subjects&quot; Chief Moderator Access
                </label>
              </div>

              {!allSubjectsScope && (
                <div className="flex flex-wrap items-center gap-2">
                  {state.subjects.map((subj) => {
                    const active = selectedSubjectIds.includes(subj.id);
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => toggleSubject(subj.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-900 text-white border-indigo-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {subj.name} ({subj.code})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Create Account & Generate Credentials
            </button>
          </div>
        </form>
      </div>

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-950">
            Active Personnel Directory ({state.users.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-5 py-3 text-left">Name & Department</th>
                <th className="px-4 py-3 text-left">Role</th>
                <th className="px-4 py-3 text-left">Subject Scope</th>
                <th className="px-4 py-3 text-left">Credentials</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.users.map((u) => {
                const isSelf = u.id === currentUser.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-950">
                        {u.name}{' '}
                        {isSelf && (
                          <span className="text-[11px] font-medium text-indigo-800 ml-1">
                            (Current Session)
                          </span>
                        )}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {u.department} · {u.email}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-800 capitalize">
                      {u.role}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{getScopeLabel(u)}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-700">
                      <div>{u.username}</div>
                      <div className="text-slate-400">{u.password}</div>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => handleCopyCreds(u)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                      >
                        {copiedId === u.id ? 'Copied' : 'Copy'}
                      </button>
                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            onClick={() => switchUser(u.id)}
                            className="px-2.5 py-1 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer"
                          >
                            Switch To
                          </button>
                          <button
                            type="button"
                            onClick={() => updateUser(u.id, { active: !u.active })}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                              u.active
                                ? 'text-amber-800 bg-amber-50 hover:bg-amber-100'
                                : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                            }`}
                          >
                            {u.active ? 'Disable' : 'Enable'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
