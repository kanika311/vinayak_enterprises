'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Clock, Award, CheckCircle2, ClipboardList, TrendingUp, CalendarClock,
  Users, ArrowRight, IndianRupee,
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell,
} from 'recharts';
import { empGet } from '@/lib/employee-api';
import { EmployeePermissionGuard, useEmployee } from '@/components/employee/employee-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { EmployeeDashboardData } from '@/types/employee';

const PIE_COLORS = ['#0284c7', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#64748b', '#06b6d4'];

function fmtHMS(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

function fmtIST(dt?: string) {
  if (!dt) return '—';
  return new Date(dt).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function EmployeeDashboardContent() {
  const { activeSeconds, isOnBreak } = useEmployee();

  const { data, isLoading } = useQuery({
    queryKey: ['employee-dashboard'],
    queryFn: () => empGet<EmployeeDashboardData>('/employee/dashboard'),
    refetchInterval: 30_000,
  });

  if (isLoading || !data) {
    return (
      <div className="py-20 flex justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-sky-600 border-t-transparent" />
      </div>
    );
  }

  const targetPct = Math.min(
    100,
    Math.round((data.payroll.completedTodayCount / Math.max(1, data.payroll.dailyTarget)) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Welcome back, {data.account.name}
          </h1>
          <p className="text-sm text-slate-500">
            Vinayak Enterprises Sales &amp; CRM Performance Overview (IST)
          </p>
        </div>
        <Link href="/employee/tasks">
          <Button className="bg-sky-600 hover:bg-sky-700 text-white">
            Open My Tasks CRM <ArrowRight className="h-4 w-4 ml-1.5" />
          </Button>
        </Link>
      </div>

      {/* Account & Shift Card + Salary & Daily Bonus Tracker */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-sky-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <Clock className="h-5 w-5 text-sky-600" />
              Account &amp; Shift Status
            </h2>
            <Badge
              className={
                isOnBreak
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }
            >
              {isOnBreak ? '☕ On Break' : '● Online & Active'}
            </Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
              <p className="text-slate-500">Today&apos;s Login</p>
              <p className="font-bold text-slate-900 text-sm mt-0.5">
                {fmtIST(data.account.lastLoginAt)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
              <p className="text-slate-500">Last Logout</p>
              <p className="font-bold text-slate-900 text-sm mt-0.5">
                {fmtIST(data.account.lastLogoutAt)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
              <p className="text-emerald-700">Active Work</p>
              <p className="font-bold text-emerald-900 text-sm mt-0.5">
                {fmtHMS(Math.max(activeSeconds, data.account.activeSecondsToday))}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
              <p className="text-amber-700">Break Time</p>
              <p className="font-bold text-amber-900 text-sm mt-0.5">
                {fmtHMS(data.account.breakSecondsToday)}
              </p>
            </div>
          </div>

          {/* Today's Session History */}
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase mb-2">
              Today&apos;s Sessions ({data.account.todaySessions.length})
            </p>
            <div className="max-h-28 overflow-y-auto space-y-1.5 text-xs">
              {data.account.todaySessions.map((s) => (
                <div
                  key={s._id}
                  className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-100"
                >
                  <span>
                    Login: <strong>{fmtIST(s.loginAt)}</strong>
                    {s.logoutAt ? ` · Out: ${fmtIST(s.logoutAt)}` : ' · Active'}
                  </span>
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {s.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Salary & Daily Target Bonus Tracker */}
        <div className="bg-gradient-to-br from-[#1a3a6b] to-sky-700 text-white rounded-2xl p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-300" />
              Payroll &amp; Daily Target Bonus
            </h2>
            <span className="text-xs bg-white/15 px-2.5 py-1 rounded-full font-semibold">
              Target: {data.payroll.dailyTarget} leads/day
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white/10 rounded-xl p-3.5">
              <p className="text-xs text-sky-100 flex items-center gap-1">
                <IndianRupee className="h-3.5 w-3.5" /> Monthly Salary
              </p>
              <p className="text-2xl font-extrabold mt-1">
                ₹{data.payroll.monthlySalary.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white/10 rounded-xl p-3.5">
              <p className="text-xs text-sky-100 flex items-center gap-1">
                <TrendingUp className="h-3.5 w-3.5 text-amber-300" /> Incentive Bonus
              </p>
              <p className="text-2xl font-extrabold text-amber-300 mt-1">
                +₹{data.payroll.incentiveAmount.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold mb-1.5">
              <span>
                Today&apos;s Progress: {data.payroll.completedTodayCount} / {data.payroll.dailyTarget} completed leads
              </span>
              <span>{targetPct}%</span>
            </div>
            <div className="w-full h-3 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 rounded-full transition-all duration-500"
                style={{ width: `${targetPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Open Tasks', value: data.summary.openTasks, color: 'text-sky-700', icon: ClipboardList },
          { label: 'Completed Tasks', value: data.summary.completedTasks, color: 'text-emerald-700', icon: CheckCircle2 },
          { label: 'Total Assigned', value: data.summary.totalAssigned, color: 'text-slate-900', icon: Users },
          { label: 'Pending Follow-ups', value: data.summary.pendingFollowUps, color: 'text-amber-700', icon: CalendarClock },
          { label: 'Active Leads', value: data.summary.activeLeads, color: 'text-indigo-700', icon: TrendingUp },
          { label: 'Converted / Paid', value: data.summary.convertedLeads, color: 'text-orange-600', icon: Award },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white rounded-xl border border-sky-100 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-semibold text-slate-500">{card.label}</span>
                <Icon className="h-4 w-4" />
              </div>
              <p className={`text-2xl font-extrabold mt-2 ${card.color}`}>{card.value}</p>
            </div>
          );
        })}
      </div>

      {/* Visual Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-sky-100 p-5 shadow-xs">
          <h3 className="font-bold text-sm text-slate-800 mb-4">Lead Status Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.statusBreakdown}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label={(entry) => `${entry.status} (${entry.count})`}
                >
                  {data.charts.statusBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-sky-100 p-5 shadow-xs">
          <h3 className="font-bold text-sm text-slate-800 mb-4">Top Cities &amp; Lead Sources</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.cityBreakdown}>
                <XAxis dataKey="city" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function EmployeeDashboardPage() {
  return (
    <EmployeePermissionGuard module="dashboard">
      <EmployeeDashboardContent />
    </EmployeePermissionGuard>
  );
}
