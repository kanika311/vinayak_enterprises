'use client';

import { useQuery } from '@tanstack/react-query';
import { empGet } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { Badge } from '@/components/ui/badge';

export default function EmployeeAuditLogsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['employee-audit-logs'],
    queryFn: () =>
      empGet<{
        logs: { _id: string; action: string; targetType?: string; createdAt: string; details?: Record<string, unknown> }[];
      }>('/employee/audit-logs'),
  });

  return (
    <EmployeePermissionGuard module="auditLogs">
      <div className="space-y-4">
        <h1 className="text-xl font-extrabold text-slate-900">My Activity &amp; Audit Logs</h1>
        <div className="bg-white rounded-2xl border border-sky-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-sky-50 border-b text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Timestamp (IST)</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={4} className="p-8 text-center">Loading...</td></tr>
              ) : (data?.logs || []).map((log) => (
                <tr key={log._id}>
                  <td className="px-4 py-3">{new Date(log.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                  <td className="px-4 py-3"><Badge variant="outline">{log.action}</Badge></td>
                  <td className="px-4 py-3">{log.targetType || '—'}</td>
                  <td className="px-4 py-3 text-slate-500">{log.details ? JSON.stringify(log.details) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </EmployeePermissionGuard>
  );
}
