'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileSpreadsheet, Plus, Download, RotateCcw, Trash2, Eye, Upload, Loader2, CheckCircle2, MessageCircle,
} from 'lucide-react';
import api, { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/admin/page-header';
import { LoadingSpinner } from '@/components/admin/loading';
import { Pagination } from '@/components/admin/pagination';
import type { EmployeeUser, TaskBatchRecord, TaskRowRecord } from '@/types/employee';

export default function AdminTasksPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Assign Modal
  const [assignMode, setAssignMode] = useState<'written' | 'sheet' | null>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [dueDate, setDueDate] = useState('');
  const [whatsappMessage, setWhatsappMessage] = useState('');
  const [sheetFile, setSheetFile] = useState<File | null>(null);
  const [assignError, setAssignError] = useState('');

  // Edit Batch Fixed WhatsApp Message Modal
  const [waBatch, setWaBatch] = useState<TaskBatchRecord | null>(null);
  const [waBatchMsg, setWaBatchMsg] = useState('');

  // Inspect Batch Rows Modal
  const [viewBatchId, setViewBatchId] = useState<string | null>(null);

  const { data: employeesData } = useQuery({
    queryKey: ['admin-employees-all'],
    queryFn: () => apiGet<{ employees: EmployeeUser[] }>('/admin/employees', { limit: 100 }),
  });

  const { data: cataloguesData = [] } = useQuery({
    queryKey: ['admin-catalogues-list'],
    queryFn: () => apiGet<{ _id: string; title: string; file?: { url: string } }[]>('/catalogues'),
  });

  const { data: batchesData, isLoading } = useQuery({
    queryKey: ['admin-task-batches', page, employeeFilter, statusFilter],
    queryFn: () =>
      apiGet<{ batches: TaskBatchRecord[]; total: number; pages: number }>('/admin/tasks', {
        page,
        limit: 20,
        employeeId: employeeFilter || undefined,
        status: statusFilter,
      }),
  });

  const { data: rowsData, isLoading: rowsLoading } = useQuery({
    queryKey: ['admin-batch-rows', viewBatchId],
    queryFn: () =>
      apiGet<{ batch: TaskBatchRecord; rows: TaskRowRecord[]; total: number }>(
        `/admin/tasks/${viewBatchId}/rows`,
        { limit: 50 }
      ),
    enabled: !!viewBatchId,
  });

  const assignWrittenMutation = useMutation({
    mutationFn: () =>
      apiPost('/admin/tasks/written', {
        employeeId,
        title,
        description,
        priority,
        dueDate: dueDate || undefined,
        whatsappMessage: whatsappMessage.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-task-batches'] });
      setAssignMode(null);
      resetForm();
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      setAssignError(err?.response?.data?.message || 'Failed to assign task'),
  });

  const assignSheetMutation = useMutation({
    mutationFn: async () => {
      if (!sheetFile) throw new Error('Select a file');
      const fd = new FormData();
      fd.append('file', sheetFile);
      fd.append('employeeId', employeeId);
      fd.append('title', title || sheetFile.name);
      fd.append('description', description);
      fd.append('priority', priority);
      if (dueDate) fd.append('dueDate', dueDate);
      if (whatsappMessage.trim()) fd.append('whatsappMessage', whatsappMessage.trim());
      const { data } = await api.post('/admin/tasks/sheet', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-task-batches'] });
      setAssignMode(null);
      resetForm();
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      setAssignError(err?.response?.data?.message || 'Failed to upload & assign sheet'),
  });

  const reopenMutation = useMutation({
    mutationFn: (batchId: string) => apiPost(`/admin/tasks/${batchId}/reopen`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-task-batches'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (batchId: string) => apiDelete(`/admin/tasks/${batchId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-task-batches'] }),
  });

  const updateWaMutation = useMutation({
    mutationFn: () =>
      apiPut(`/admin/tasks/${waBatch!._id}/whatsapp-message`, { whatsappMessage: waBatchMsg }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-task-batches'] });
      setWaBatch(null);
    },
  });

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setPriority('medium');
    setDueDate('');
    setWhatsappMessage('');
    setSheetFile(null);
    setAssignError('');
  };

  const handleDownloadSheet = async (batchId: string, batchTitle: string) => {
    const res = await api.get(`/admin/tasks/${batchId}/export`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${batchTitle.replace(/[^a-z0-9-_]/gi, '_')}_export.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Task & Bulk Lead Sheet Assignment"
        description="Assign written tasks or upload Excel/CSV lead sheets (.xlsx, .xls, .csv) to employees and monitor completion."
      >
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              resetForm();
              setAssignMode('written');
            }}
          >
            <Plus className="h-4 w-4 mr-2" />
            Assign Written Task
          </Button>
          <Button
            onClick={() => {
              resetForm();
              setAssignMode('sheet');
            }}
          >
            <Upload className="h-4 w-4 mr-2" />
            Upload Excel / CSV Sheet
          </Button>
        </div>
      </PageHeader>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          value={employeeFilter}
          onChange={(e) => {
            setEmployeeFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
          <option value="">All Employees</option>
          {(employeesData?.employees || []).map((emp) => (
            <option key={emp._id} value={emp._id}>
              {emp.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
          <option value="all">All Batch Statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="submitted">Submitted</option>
          <option value="reopened">Reopened</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Batch / Task Title</th>
                <th className="px-4 py-3">Assigned To</th>
                <th className="px-4 py-3">Progress (Done/Total)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(batchesData?.batches || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No task batches assigned yet.
                  </td>
                </tr>
              ) : (
                (batchesData?.batches || []).map((b) => {
                  const emp = typeof b.assignedTo === 'object' ? b.assignedTo : null;
                  const pct = b.rowCount > 0 ? Math.round((b.doneCount / b.rowCount) * 100) : 0;
                  return (
                    <tr key={b._id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet className="h-4 w-4 text-[#1a3a6b] shrink-0" />
                          <div>
                            <p className="font-bold text-slate-900">{b.title}</p>
                            <p className="text-xs text-slate-400">
                              {b.type === 'sheet' ? b.sourceFileName : 'Written Task'} · Priority: {b.priority}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{emp?.name || '—'}</p>
                        <p className="text-xs text-slate-400">{emp?.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800">
                            {b.doneCount} / {b.rowCount}
                          </span>
                          <span className="text-xs text-slate-500">({pct}%)</span>
                        </div>
                        <div className="w-28 h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
                          <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          className={
                            b.status === 'submitted'
                              ? 'bg-emerald-100 text-emerald-800'
                              : b.status === 'reopened'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }
                        >
                          {b.status}
                        </Badge>
                        {b.submittedAt && (
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {new Date(b.submittedAt).toLocaleDateString('en-IN')}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {new Date(b.createdAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setWaBatch(b);
                              setWaBatchMsg(b.whatsappMessage || '');
                            }}
                            title="Set / Edit Fixed WhatsApp Message"
                          >
                            <MessageCircle className={`h-3.5 w-3.5 ${b.whatsappMessage ? 'text-emerald-600' : 'text-slate-400'}`} />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setViewBatchId(b._id)}
                            title="View Rows"
                          >
                            <Eye className="h-3.5 w-3.5 mr-1" /> Rows
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownloadSheet(b._id, b.title)}
                            title="Download Completion Sheet (.xlsx)"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          {b.status === 'submitted' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => reopenMutation.mutate(b._id)}
                              title="Reopen Batch"
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (
                                confirm(
                                  `Delete entire task sheet "${b.title}" (${b.rowCount} rows)? This cannot be undone.`
                                )
                              ) {
                                deleteMutation.mutate(b._id);
                              }
                            }}
                            title="Delete Task Batch"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {batchesData && batchesData.pages > 1 && (
        <Pagination page={page} pages={batchesData.pages} onPageChange={setPage} />
      )}

      {/* Assign Modal */}
      {assignMode && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">
              {assignMode === 'sheet'
                ? 'Bulk Upload Excel / CSV Lead Sheet'
                : 'Assign Written Task to Employee'}
            </h3>
            {assignError && (
              <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">{assignError}</div>
            )}
            <div className="space-y-3">
              <div>
                <Label>Select Employee *</Label>
                <select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm mt-1"
                >
                  <option value="">-- Choose Employee --</option>
                  {(employeesData?.employees || [])
                    .filter((e) => e.status !== 'Banned')
                    .map((e) => (
                      <option key={e._id} value={e._id}>
                        {e.name} ({e.email})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <Label>Task / Batch Title *</Label>
                <Input
                  placeholder={
                    assignMode === 'sheet'
                      ? 'e.g., Ambala Medical Colleges Lead Sheet'
                      : 'e.g., Follow up with Delhi Distributor RFQs'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              {assignMode === 'sheet' && (
                <div>
                  <Label>Excel / CSV File (.xlsx, .xls, .csv) *</Label>
                  <Input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => setSheetFile(e.target.files?.[0] || null)}
                    className="mt-1"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Auto-maps columns: Name, Phone/WhatsApp, Email, City, State, Pincode, Gender, Concern/Product Inquiry, Remark, Status, Sr No.
                  </p>
                </div>
              )}
              <div>
                <Label>Description / Instructions</Label>
                <Textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div>
                <Label>Fixed WhatsApp Message (Optional — 1-click send for employee)</Label>
                <Textarea
                  rows={2}
                  placeholder="e.g., Hello {name}, greetings from Vinayak Enterprises Ambala!..."
                  value={whatsappMessage}
                  onChange={(e) => setWhatsappMessage(e.target.value)}
                />
                {cataloguesData.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {cataloguesData.map((c) => (
                      <button
                        key={c._id}
                        type="button"
                        onClick={() => {
                          if (!c.file?.url) return;
                          setWhatsappMessage((prev) => `${prev.trim()}\n📄 ${c.title}: ${c.file!.url}`.trim());
                        }}
                        className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold hover:bg-emerald-100"
                      >
                        + Attach {c.title} PDF
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-slate-500 mt-0.5">
                  If set, clicking WhatsApp on any lead in this batch sends this exact message in 1 click. Supports {'{name}'}.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Priority</Label>
                  <select
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as 'low' | 'medium' | 'high' | 'urgent')
                    }
                    className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <Label>Due Date (optional)</Label>
                  <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setAssignMode(null)}>
                Cancel
              </Button>
              <Button
                disabled={
                  !employeeId ||
                  (assignMode === 'written' ? !title : !sheetFile) ||
                  assignWrittenMutation.isPending ||
                  assignSheetMutation.isPending
                }
                onClick={() =>
                  assignMode === 'written'
                    ? assignWrittenMutation.mutate()
                    : assignSheetMutation.mutate()
                }
              >
                {(assignWrittenMutation.isPending || assignSheetMutation.isPending) && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                Assign Task
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Fixed WhatsApp Message Modal */}
      {waBatch && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-emerald-600" />
              Fixed WhatsApp Message — {waBatch.title}
            </h3>
            <div>
              <Label>Message Template (supports {'{name}'}, leave blank to let employee choose)</Label>
              <Textarea
                rows={4}
                value={waBatchMsg}
                onChange={(e) => setWaBatchMsg(e.target.value)}
                placeholder="Hello {name}, greetings from Vinayak Enterprises..."
                className="mt-1.5"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setWaBatch(null)}>
                Cancel
              </Button>
              <Button
                disabled={updateWaMutation.isPending}
                onClick={() => updateWaMutation.mutate()}
              >
                {updateWaMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save Message
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Inspect Rows Modal */}
      {viewBatchId && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-3 mb-4">
              <div>
                <h3 className="font-bold text-lg text-slate-900">
                  {rowsData?.batch?.title || 'Batch Rows'}
                </h3>
                <p className="text-xs text-slate-500">
                  Showing first 50 rows of {rowsData?.total || 0} total
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setViewBatchId(null)}>
                Close
              </Button>
            </div>
            <div className="overflow-auto flex-1">
              {rowsLoading ? (
                <LoadingSpinner />
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Sr</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">City</th>
                      <th className="px-3 py-2">Concern</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Latest Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(rowsData?.rows || []).map((r) => (
                      <tr key={r._id}>
                        <td className="px-3 py-2">{r.srNo}</td>
                        <td className="px-3 py-2 font-semibold">{r.name}</td>
                        <td className="px-3 py-2">{r.phone || r.whatsapp || '—'}</td>
                        <td className="px-3 py-2">{r.city || '—'}</td>
                        <td className="px-3 py-2">{r.concern || '—'}</td>
                        <td className="px-3 py-2">
                          <Badge variant="outline">{r.status}</Badge>
                        </td>
                        <td className="px-3 py-2 max-w-xs truncate">{r.latestRemark || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
