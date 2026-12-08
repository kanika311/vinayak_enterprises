'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Clock, Coffee, PowerOff, Calendar } from 'lucide-react';
import { apiGet, apiPost } from '@/lib/api';
import { ADMIN_BASE } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/admin/page-header';
import { LoadingSpinner } from '@/components/admin/loading';
import { Pagination } from '@/components/admin/pagination';
import type { EmployeeSessionRecord, EmployeeUser } from '@/types/employee';

function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}h ${m}m ${s}s`;
}

function fmtIST(dt?: string) {
  if (!dt) return '—';
  return new Date(dt).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function EmployeeSessionsPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const qc = useQueryClient();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-employee-sessions', id, fromDate, toDate, page],
    queryFn: () =>
      apiGet<{
        employee: EmployeeUser;
        sessions: EmployeeSessionRecord[];
        dailySummary: {
          _id: string;
          sessionCount: number;
          totalActiveSeconds: number;
          totalBreakSeconds: number;
          firstLogin: string;
          lastLogout?: string;
        }[];
        summary: {
          totalSessions: number;
          totalActiveSeconds: number;
          totalBreakSeconds: number;
        };
        pages: number;
      }>(`/admin/employees/${id}/sessions`, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        limit: 25,
      }),
    refetchInterval: 20_000,
  });

  const forceLogoutMutation = useMutation({
    mutationFn: () => apiPost(`/admin/employees/${id}/force-logout`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-employee-sessions', id] }),
  });

  if (isLoading) return <LoadingSpinner />;

  const emp = data?.employee;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link href={`${ADMIN_BASE}/employees`}>
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" /> Back to Employees
          </Button>
        </Link>
        {emp?.presence !== 'offline' && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              if (confirm(`Force logout ${emp?.name}?`)) forceLogoutMutation.mutate();
            }}
          >
            <PowerOff className="h-4 w-4 mr-1.5" /> Force Logout
          </Button>
        )}
      </div>

      <PageHeader
        title={`Live Sessions & Attendance — ${emp?.name || ''}`}
        description="Real-time Online / Break / Offline status, IST timestamps, idle auto-logout events, and break logs."
      >
        <Badge
          className={
            emp?.presence === 'online'
              ? 'bg-emerald-100 text-emerald-800 text-sm px-3 py-1'
              : emp?.presence === 'on_break'
              ? 'bg-amber-100 text-amber-800 text-sm px-3 py-1'
              : 'bg-slate-200 text-slate-700 text-sm px-3 py-1'
          }
        >
          {emp?.presence === 'online'
            ? '● Online Now'
            : emp?.presence === 'on_break'
            ? '☕ On Break / Meeting'
            : '○ Offline'}
        </Badge>
      </PageHeader>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-semibold uppercase">Total Sessions (Filtered)</p>
          <p className="text-2xl font-extrabold text-[#1a3a6b] mt-1">{data?.summary.totalSessions || 0}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-semibold uppercase flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-emerald-600" /> Total Active Work Time
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">
            {fmtDuration(data?.summary.totalActiveSeconds || 0)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 font-semibold uppercase flex items-center gap-1">
            <Coffee className="h-3.5 w-3.5 text-amber-600" /> Total Break Time
          </p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1">
            {fmtDuration(data?.summary.totalBreakSeconds || 0)}
          </p>
        </div>
      </div>

      {/* Date Range Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="text-xs font-semibold text-slate-600 block mb-1">From Date (IST)</label>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600 block mb-1">To Date (IST)</label>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {(fromDate || toDate) && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setFromDate('');
              setToDate('');
            }}
          >
            Clear Dates
          </Button>
        )}
      </div>

      {/* Daily Summary Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <div className="px-4 py-3 border-b bg-slate-50 font-bold text-sm text-slate-800 flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[#1a3a6b]" /> Daily Attendance Summary (IST)
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50/70 border-b text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Date (IST)</th>
              <th className="px-4 py-2.5">Sessions</th>
              <th className="px-4 py-2.5">First Login</th>
              <th className="px-4 py-2.5">Last Logout</th>
              <th className="px-4 py-2.5">Active Hours</th>
              <th className="px-4 py-2.5">Break Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.dailySummary || []).map((d) => (
              <tr key={d._id}>
                <td className="px-4 py-2.5 font-bold text-slate-900">{d._id}</td>
                <td className="px-4 py-2.5">{d.sessionCount}</td>
                <td className="px-4 py-2.5 text-xs">{fmtIST(d.firstLogin)}</td>
                <td className="px-4 py-2.5 text-xs">{fmtIST(d.lastLogout)}</td>
                <td className="px-4 py-2.5 font-semibold text-emerald-700">
                  {fmtDuration(d.totalActiveSeconds)}
                </td>
                <td className="px-4 py-2.5 text-amber-700">{fmtDuration(d.totalBreakSeconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detailed Session Log */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <div className="px-4 py-3 border-b bg-slate-50 font-bold text-sm text-slate-800">
          Detailed Session &amp; Break Logs
        </div>
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50/70 border-b text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Login (IST)</th>
              <th className="px-4 py-2.5">Logout (IST)</th>
              <th className="px-4 py-2.5">Status / Reason</th>
              <th className="px-4 py-2.5">Active Work</th>
              <th className="px-4 py-2.5">Breaks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.sessions || []).map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-3 text-xs font-medium">{fmtIST(s.loginAt)}</td>
                <td className="px-4 py-3 text-xs">{fmtIST(s.logoutAt)}</td>
                <td className="px-4 py-3">
                  <Badge variant="outline" className="capitalize">
                    {s.status} {s.logoutReason ? `(${s.logoutReason.replace('_', ' ')})` : ''}
                  </Badge>
                </td>
                <td className="px-4 py-3 font-semibold text-emerald-700">{fmtDuration(s.activeSeconds)}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {s.breaks?.length || 0} breaks ({fmtDuration(s.totalBreakSeconds || 0)})
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && data.pages > 1 && <Pagination page={page} pages={data.pages} onPageChange={setPage} />}
    </div>
  );
}
