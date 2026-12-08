'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  UserPlus, Search, Shield, Clock, Ban, CheckCircle2, Trash2, Edit2,
  Megaphone, Trophy, FileSpreadsheet, Send, Loader2,
} from 'lucide-react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { ADMIN_BASE } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/admin/page-header';
import { LoadingSpinner } from '@/components/admin/loading';
import { Pagination } from '@/components/admin/pagination';
import { EMPLOYEE_MODULE_LIST, type EmployeeUser } from '@/types/employee';

function formatDuration(seconds: number) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${hrs}h ${mins}m`;
}

export default function AdminEmployeesPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [activeTab, setActiveTab] = useState<'directory' | 'leaderboard' | 'alerts'>('directory');

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeUser | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    monthlySalary: '15000',
    incentiveAmount: '2000',
    dailyTarget: '25',
    idleTimeoutMinutes: '30',
  });
  const [formError, setFormError] = useState('');

  // Broadcast / Direct Alert modal state
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertForm, setAlertForm] = useState({
    title: '',
    message: '',
    priority: 'high' as 'normal' | 'high' | 'urgent',
    targetAll: true,
    employeeIds: [] as string[],
    requireAck: true,
    playSound: true,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin-employees', page, search, statusFilter],
    queryFn: () =>
      apiGet<{ employees: EmployeeUser[]; total: number; pages: number }>('/admin/employees', {
        page,
        limit: 15,
        search: search || undefined,
        status: statusFilter || undefined,
      }),
  });

  const { data: leaderboardData } = useQuery({
    queryKey: ['admin-employee-leaderboard'],
    queryFn: () =>
      apiGet<{
        leaderboard: (EmployeeUser & {
          activeSeconds: number;
          completedTasks: number;
          progressedCount: number;
          convertedCount: number;
          totalAssigned: number;
        })[];
      }>('/admin/employees/leaderboard'),
    enabled: activeTab === 'leaderboard',
  });

  const { data: alertsData } = useQuery({
    queryKey: ['admin-employee-alerts'],
    queryFn: () =>
      apiGet<{
        alerts: {
          _id: string;
          title: string;
          message: string;
          priority: string;
          targetAll: boolean;
          createdAt: string;
          recipients: { employee: { name: string }; acknowledgedAt?: string }[];
        }[];
      }>('/admin/employee-alerts'),
    enabled: activeTab === 'alerts',
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password || undefined,
        monthlySalary: Number(form.monthlySalary) || 0,
        incentiveAmount: Number(form.incentiveAmount) || 0,
        dailyTarget: Number(form.dailyTarget) || 25,
        idleTimeoutMinutes: Number(form.idleTimeoutMinutes) || 30,
      };
      if (editing?._id) {
        return apiPut(`/admin/employees/${editing._id}`, payload);
      }
      return apiPost('/admin/employees', {
        ...payload,
        password: form.password,
        permissions: EMPLOYEE_MODULE_LIST.slice(0, 7).map((m) => m.key),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-employees'] });
      setFormOpen(false);
      setEditing(null);
      setFormError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setFormError(err?.response?.data?.message || 'Failed to save employee');
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'Active' | 'Banned' }) =>
      apiPut(`/admin/employees/${id}`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-employees'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/admin/employees/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-employees'] }),
  });

  const sendAlertMutation = useMutation({
    mutationFn: () => apiPost('/admin/employee-alerts', alertForm),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-employee-alerts'] });
      setAlertOpen(false);
      setAlertForm({
        title: '',
        message: '',
        priority: 'high',
        targetAll: true,
        employeeIds: [],
        requireAck: true,
        playSound: true,
      });
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      email: '',
      phone: '',
      password: '',
      monthlySalary: '15000',
      incentiveAmount: '2000',
      dailyTarget: '25',
      idleTimeoutMinutes: '30',
    });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (emp: EmployeeUser) => {
    setEditing(emp);
    setForm({
      name: emp.name,
      email: emp.email,
      phone: emp.phone || '',
      password: '',
      monthlySalary: String(emp.monthlySalary || 0),
      incentiveAmount: String(emp.incentiveAmount || 0),
      dailyTarget: String(emp.dailyTarget || 25),
      idleTimeoutMinutes: String(emp.idleTimeoutMinutes || 30),
    });
    setFormError('');
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Management"
        description="Manage Vinayak Enterprises team accounts, payroll, granular permissions, live attendance, and instant alerts."
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setAlertOpen(true)}>
            <Megaphone className="h-4 w-4 mr-2 text-orange-600" />
            Send Alert
          </Button>
          <Link href={`${ADMIN_BASE}/tasks`}>
            <Button variant="outline">
              <FileSpreadsheet className="h-4 w-4 mr-2 text-[#1a3a6b]" />
              Assign Tasks / Sheets
            </Button>
          </Link>
          <Button onClick={openCreate}>
            <UserPlus className="h-4 w-4 mr-2" />
            Add Employee
          </Button>
        </div>
      </PageHeader>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'directory' ? 'bg-[#1a3a6b] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Employees ({data?.total || 0})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('leaderboard')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
            activeTab === 'leaderboard' ? 'bg-[#1a3a6b] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Trophy className="h-4 w-4 text-amber-500" />
          Leaderboard &amp; Productivity
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('alerts')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
            activeTab === 'alerts' ? 'bg-[#1a3a6b] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Megaphone className="h-4 w-4 text-orange-500" />
          Sent Alerts
        </button>
      </div>

      {activeTab === 'directory' && (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by name, email or phone..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 bg-white"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Banned">Banned</option>
            </select>
          </div>

          {isLoading ? (
            <LoadingSpinner />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Presence</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Payroll &amp; Target</th>
                    <th className="px-4 py-3">Idle Timeout</th>
                    <th className="px-4 py-3">Today / Tasks</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.employees || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No employees found. Click &ldquo;Add Employee&rdquo; to create your first team member.
                      </td>
                    </tr>
                  ) : (
                    (data?.employees || []).map((emp) => (
                      <tr key={emp._id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{emp.name}</p>
                          <p className="text-xs text-slate-500">{emp.email}</p>
                          {emp.phone && <p className="text-xs text-slate-400">{emp.phone}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={
                              emp.presence === 'online'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : emp.presence === 'on_break'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }
                          >
                            {emp.presence === 'online'
                              ? '● Online'
                              : emp.presence === 'on_break'
                              ? '☕ On Break'
                              : '○ Offline'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            className={
                              emp.status === 'Banned'
                                ? 'bg-red-100 text-red-700 hover:bg-red-100'
                                : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
                            }
                          >
                            {emp.status || 'Active'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800">
                            ₹{(emp.monthlySalary || 0).toLocaleString('en-IN')}/mo
                          </p>
                          <p className="text-xs text-emerald-700">
                            +₹{(emp.incentiveAmount || 0).toLocaleString('en-IN')} incentive · Target {emp.dailyTarget || 25}/day
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {emp.idleTimeoutMinutes || 30} mins
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-slate-800">
                            {emp.completedTasks || 0} / {emp.totalTasks || 0} tasks done
                          </p>
                          <p className="text-xs text-slate-500">
                            Active today: {formatDuration(emp.activeSecondsToday || 0)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link href={`${ADMIN_BASE}/employees/${emp._id}/permissions`}>
                              <Button variant="outline" size="sm" title="Module Permissions">
                                <Shield className="h-3.5 w-3.5 mr-1 text-[#1a3a6b]" />
                                Perms
                              </Button>
                            </Link>
                            <Link href={`${ADMIN_BASE}/employees/${emp._id}/sessions`}>
                              <Button variant="outline" size="sm" title="Live Sessions & Attendance">
                                <Clock className="h-3.5 w-3.5 mr-1 text-sky-600" />
                                Sessions
                              </Button>
                            </Link>
                            <Button variant="ghost" size="sm" onClick={() => openEdit(emp)} title="Edit">
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                toggleStatusMutation.mutate({
                                  id: emp._id!,
                                  status: emp.status === 'Banned' ? 'Active' : 'Banned',
                                })
                              }
                              title={emp.status === 'Banned' ? 'Unban Employee' : 'Ban/Suspend Employee'}
                            >
                              {emp.status === 'Banned' ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Ban className="h-3.5 w-3.5 text-amber-600" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (confirm(`Delete ${emp.name} and all their sessions/tasks?`)) {
                                  deleteMutation.mutate(emp._id!);
                                }
                              }}
                              title="Delete Employee"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {data && data.pages > 1 && (
            <Pagination page={page} pages={data.pages} onPageChange={setPage} />
          )}
        </>
      )}

      {activeTab === 'leaderboard' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Completed Tasks</th>
                <th className="px-4 py-3">Leads Progressed</th>
                <th className="px-4 py-3">Converted</th>
                <th className="px-4 py-3">Active Hours Today</th>
                <th className="px-4 py-3">Daily Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(leaderboardData?.leaderboard || []).map((row, idx) => (
                <tr key={row._id}>
                  <td className="px-4 py-3 font-bold text-[#1a3a6b]">#{idx + 1}</td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{row.name}</p>
                    <p className="text-xs text-slate-500">{row.email}</p>
                  </td>
                  <td className="px-4 py-3 font-bold text-emerald-700">
                    {row.completedTasks} / {row.totalAssigned}
                  </td>
                  <td className="px-4 py-3">{row.progressedCount}</td>
                  <td className="px-4 py-3 font-semibold text-orange-600">{row.convertedCount}</td>
                  <td className="px-4 py-3">{formatDuration(row.activeSeconds)}</td>
                  <td className="px-4 py-3">{row.dailyTarget}/day</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'alerts' && (
        <div className="space-y-3">
          {(alertsData?.alerts || []).map((a) => (
            <div key={a._id} className="bg-white rounded-xl border border-slate-200 p-4 flex justify-between items-start">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{a.priority}</Badge>
                  <h4 className="font-bold text-slate-900">{a.title}</h4>
                </div>
                <p className="text-sm text-slate-600 mt-1">{a.message}</p>
                <p className="text-xs text-slate-400 mt-2">
                  Sent {new Date(a.createdAt).toLocaleString('en-IN')} · Recipients: {a.recipients.length} · Acknowledged:{' '}
                  {a.recipients.filter((r) => r.acknowledgedAt).length}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900">
              {editing ? `Edit Employee: ${editing.name}` : 'Create Employee Account'}
            </h3>
            {formError && (
              <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs font-medium">{formError}</div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Full Name *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <Label>Email *</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <Label>Phone / WhatsApp</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <Label>{editing ? 'New Password (optional)' : 'Password * (min 6 chars)'}</Label>
                <Input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <div>
                <Label>Monthly Salary (₹)</Label>
                <Input
                  type="number"
                  value={form.monthlySalary}
                  onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })}
                />
              </div>
              <div>
                <Label>Incentive Amount (₹)</Label>
                <Input
                  type="number"
                  value={form.incentiveAmount}
                  onChange={(e) => setForm({ ...form, incentiveAmount: e.target.value })}
                />
              </div>
              <div>
                <Label>Daily Lead Target</Label>
                <Input
                  type="number"
                  value={form.dailyTarget}
                  onChange={(e) => setForm({ ...form, dailyTarget: e.target.value })}
                />
              </div>
              <div>
                <Label>Idle Auto-Logout (minutes)</Label>
                <Input
                  type="number"
                  value={form.idleTimeoutMinutes}
                  onChange={(e) => setForm({ ...form, idleTimeoutMinutes: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editing ? 'Save Changes' : 'Create Employee'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Send Alert Modal */}
      {alertOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-orange-600" />
              Send Real-Time Employee Alert
            </h3>
            <div className="space-y-3">
              <div>
                <Label>Alert Title</Label>
                <Input
                  placeholder="e.g., Urgent Tender Follow-up Target"
                  value={alertForm.title}
                  onChange={(e) => setAlertForm({ ...alertForm, title: e.target.value })}
                />
              </div>
              <div>
                <Label>Message</Label>
                <Textarea
                  rows={3}
                  placeholder="Write announcement or instruction for employees..."
                  value={alertForm.message}
                  onChange={(e) => setAlertForm({ ...alertForm, message: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Priority</Label>
                  <select
                    value={alertForm.priority}
                    onChange={(e) =>
                      setAlertForm({ ...alertForm, priority: e.target.value as 'normal' | 'high' | 'urgent' })
                    }
                    className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent (Popup + Audio)</option>
                  </select>
                </div>
                <div>
                  <Label>Recipients</Label>
                  <select
                    value={alertForm.targetAll ? 'all' : 'selected'}
                    onChange={(e) => setAlertForm({ ...alertForm, targetAll: e.target.value === 'all' })}
                    className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm"
                  >
                    <option value="all">All Active Employees</option>
                    <option value="selected">Specific Employees</option>
                  </select>
                </div>
              </div>
              {!alertForm.targetAll && (
                <div className="max-h-32 overflow-y-auto border rounded-lg p-2 space-y-1">
                  {(data?.employees || []).map((emp) => (
                    <label key={emp._id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alertForm.employeeIds.includes(emp._id!)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...alertForm.employeeIds, emp._id!]
                            : alertForm.employeeIds.filter((x) => x !== emp._id);
                          setAlertForm({ ...alertForm, employeeIds: next });
                        }}
                      />
                      <span>{emp.name}</span>
                    </label>
                  ))}
                </div>
              )}
              <div className="flex gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alertForm.requireAck}
                    onChange={(e) => setAlertForm({ ...alertForm, requireAck: e.target.checked })}
                  />
                  Require Acknowledgment
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alertForm.playSound}
                    onChange={(e) => setAlertForm({ ...alertForm, playSound: e.target.checked })}
                  />
                  Play Audio Chime
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAlertOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => sendAlertMutation.mutate()}
                disabled={sendAlertMutation.isPending || !alertForm.title || !alertForm.message}
              >
                <Send className="h-4 w-4 mr-2" />
                Send Alert
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
