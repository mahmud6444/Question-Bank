import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AuditActionType, Role } from '../types';
import { downloadTextFile } from '../utils/exportDoc';

const ACTION_LABELS: Record<AuditActionType, string> = {
  LOGIN_SWITCH: 'Login / Role Switch',
  QUESTION_ADDED: 'Question Added',
  QUESTION_EDITED: 'Question Edited',
  QUESTION_DELETED: 'Question Deleted',
  BULK_IMPORT: 'Bulk Import',
  CONFIG_UPDATED: 'Config Updated',
  MODERATOR_ASSIGNED: 'Moderator Assigned',
  USER_UPDATED: 'User Updated',
  EXAM_CREATED: 'Exam Configured',
  SETS_GENERATED: 'Sets Generated',
  EXAM_EXPORTED: 'Exam Exported',
  EXAM_ARCHIVED: 'Exam Archived',
  SYSTEM_RESET: 'System Reset',
};

export const AuditLogView: React.FC = () => {
  const { state } = useApp();
  const [roleFilter, setRoleFilter] = useState<'ALL' | Role>('ALL');
  const [actionFilter, setActionFilter] = useState<'ALL' | AuditActionType>('ALL');
  const [search, setSearch] = useState('');

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.auditLogs.filter((entry) => {
      if (roleFilter !== 'ALL' && entry.userRole !== roleFilter) return false;
      if (actionFilter !== 'ALL' && entry.actionType !== actionFilter) return false;
      if (
        q &&
        !entry.userName.toLowerCase().includes(q) &&
        !entry.details.toLowerCase().includes(q) &&
        !ACTION_LABELS[entry.actionType].toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.auditLogs, roleFilter, actionFilter, search]);

  const handleExportCsv = () => {
    const header = 'Timestamp,User,Role,Action,Details';
    const rows = filteredLogs.map((l) =>
      [
        l.timestamp,
        `"${l.userName.replace(/"/g, '""')}"`,
        l.userRole,
        ACTION_LABELS[l.actionType],
        `"${l.details.replace(/"/g, '""')}"`,
      ].join(',')
    );
    downloadTextFile([header, ...rows].join('\n'), 'bcps_audit_log.csv', 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">
            System Activity & Audit Log
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Immutable operational ledger tracking logins, question authoring, moderator assignments, set generation, exports, and exam archival.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user name or event details..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'ALL' | Role)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
        >
          <option value="ALL">All Roles</option>
          <option value="admin">Admin</option>
          <option value="moderator">Moderator</option>
          <option value="operator">Operator</option>
        </select>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value as 'ALL' | AuditActionType)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700"
        >
          <option value="ALL">All Action Types</option>
          {(Object.keys(ACTION_LABELS) as AuditActionType[]).map((key) => (
            <option key={key} value={key}>
              {ACTION_LABELS[key]}
            </option>
          ))}
        </select>
      </div>

      {/* Audit Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-5 py-3 text-left w-44">Timestamp</th>
                <th className="px-4 py-3 text-left w-48">User</th>
                <th className="px-4 py-3 text-left w-24">Role</th>
                <th className="px-4 py-3 text-left w-40">Action</th>
                <th className="px-5 py-3 text-left">Event Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    No audit log records match your current filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {log.userName}
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-700 whitespace-nowrap">
                      {log.userRole}
                    </td>
                    <td className="px-4 py-3 font-semibold text-indigo-900 whitespace-nowrap">
                      {ACTION_LABELS[log.actionType]}
                    </td>
                    <td className="px-5 py-3 text-slate-700 leading-relaxed">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
