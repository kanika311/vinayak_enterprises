'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search, RefreshCw, Send, ArrowRightLeft, MessageCircle, CalendarClock,
  CheckCircle2, Eye, Edit2, History, X, Trash2, Loader2, Undo2, Mail,
} from 'lucide-react';
import { empGet, empPost, empPut } from '@/lib/employee-api';
import { EmployeePermissionGuard, useEmployee } from '@/components/employee/employee-context';
import { TaskRemarkHistoryList } from '@/components/employee/task-remark-history-list';
import {
  EmployeeWhatsAppModal,
  formatWhatsAppNumber,
  buildSafeWhatsAppUrl,
  getSavedWhatsAppPrefs,
} from '@/components/employee/employee-whatsapp-modal';
import { EmployeeEmailModal } from '@/components/employee/employee-email-modal';
import { TransferTaskLeadsModal } from '@/components/employee/transfer-task-leads-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  TASK_STATUS_OPTIONS,
  type TaskBatchRecord,
  type TaskRowRecord,
  type TaskStatusOption,
} from '@/types/employee';

function TasksCRMContent() {
  const qc = useQueryClient();
  const { employee } = useEmployee();
  const searchParams = useSearchParams();
  const urlBatchId = searchParams?.get('batchId') || '';

  const [selectedBatchId, setSelectedBatchId] = useState(urlBatchId);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [followUpFrom, setFollowUpFrom] = useState('');
  const [followUpTo, setFollowUpTo] = useState('');
  const [followUpTime, setFollowUpTime] = useState('');

  // Selection & Shift+Click
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lastClickedIdx, setLastClickedIdx] = useState<number | null>(null);

  // Inline remark draft map
  const [remarkDrafts, setRemarkDrafts] = useState<Record<string, string>>({});

  // Modals
  const [followUpRow, setFollowUpRow] = useState<TaskRowRecord | null>(null);
  const [fuDate, setFuDate] = useState('');
  const [fuTime, setFuTime] = useState('');
  const [fuRemark, setFuRemark] = useState('');

  const [historyRow, setHistoryRow] = useState<TaskRowRecord | null>(null);
  const [waLeads, setWaLeads] = useState<TaskRowRecord[] | null>(null);
  const [waConfigOpen, setWaConfigOpen] = useState(false);
  const [emailLead, setEmailLead] = useState<TaskRowRecord | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);

  const { data: batches = [], isLoading: batchesLoading } = useQuery({
    queryKey: ['employee-task-batches'],
    queryFn: () => empGet<TaskBatchRecord[]>('/employee/tasks/batches'),
  });

  useEffect(() => {
    if (urlBatchId) {
      setSelectedBatchId(urlBatchId);
    } else if (!selectedBatchId && batches.length > 0) {
      setSelectedBatchId(batches[0]._id);
    }
  }, [batches, urlBatchId, selectedBatchId]);

  const { data: rowsData, isLoading: rowsLoading } = useQuery({
    queryKey: [
      'employee-batch-rows',
      selectedBatchId,
      page,
      limit,
      search,
      statusFilter,
      followUpFrom,
      followUpTo,
      followUpTime,
    ],
    queryFn: () =>
      empGet<{ batch: TaskBatchRecord; rows: TaskRowRecord[]; total: number; pages: number }>(
        `/employee/tasks/batches/${selectedBatchId}/rows`,
        {
          page,
          limit,
          search: search || undefined,
          status: statusFilter,
          followUpFrom: followUpFrom || undefined,
          followUpTo: followUpTo || undefined,
          followUpTime: followUpTime || undefined,
        }
      ),
    enabled: !!selectedBatchId,
  });

  const rows = rowsData?.rows || [];
  const activeBatch = rowsData?.batch;
  const isLocked = activeBatch?.status === 'submitted';

  // Only show columns that actually have data in the sheet
  const hasRealNames = rows.some((r) => r.name && !/^Lead #\d+$/.test(r.name.trim()));
  const hasLocation = rows.some((r) => Boolean(r.city || r.state || r.pincode));
  const showLeadCol = hasRealNames || hasLocation;
  const hasEmail = rows.some((r) => Boolean(r.email && r.email.trim()));
  const hasConcern = rows.some((r) => Boolean(r.concern && r.concern.trim()));
  const totalCols = 8 + (showLeadCol ? 1 : 0) + (hasEmail ? 1 : 0) + (hasConcern ? 1 : 0);

  const updateRowMutation = useMutation({
    mutationFn: ({
      rowId,
      payload,
    }: {
      rowId: string;
      payload: Record<string, unknown>;
    }) => empPut<TaskRowRecord>(`/employee/tasks/rows/${rowId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
      qc.invalidateQueries({ queryKey: ['employee-task-batches'] });
      qc.invalidateQueries({ queryKey: ['employee-dashboard'] });
    },
  });

  const convertMutation = useMutation({
    mutationFn: ({
      rowId,
      targetModule,
    }: {
      rowId: string;
      targetModule: 'customers' | 'inquiries' | 'distributors';
    }) => empPost(`/employee/tasks/rows/${rowId}/convert`, { targetModule }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
      qc.invalidateQueries({ queryKey: ['employee-task-batches'] });
    },
  });

  const unconvertMutation = useMutation({
    mutationFn: (rowId: string) => empPost(`/employee/tasks/rows/${rowId}/unconvert`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
      qc.invalidateQueries({ queryKey: ['employee-task-batches'] });
      qc.invalidateQueries({ queryKey: ['employee-customers'] });
      qc.invalidateQueries({ queryKey: ['employee-inquiries'] });
    },
  });

  const resyncMutation = useMutation({
    mutationFn: () => empPost(`/employee/tasks/batches/${selectedBatchId}/resync`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] }),
  });

  const submitBatchMutation = useMutation({
    mutationFn: () => empPost(`/employee/tasks/batches/${selectedBatchId}/submit`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-task-batches'] });
      qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
    },
  });

  const handleRowCheckbox = (idx: number, rowId: string, shiftKey: boolean) => {
    if (shiftKey && lastClickedIdx !== null) {
      const start = Math.min(lastClickedIdx, idx);
      const end = Math.max(lastClickedIdx, idx);
      const rangeIds = rows.slice(start, end + 1).map((r) => r._id);
      setSelectedIds((prev) => Array.from(new Set([...prev, ...rangeIds])));
    } else {
      setSelectedIds((prev) =>
        prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]
      );
    }
    setLastClickedIdx(idx);
  };

  const handleSelectPage = (checked: boolean) => {
    const pageIds = rows.map((r) => r._id);
    if (checked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    } else {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    }
  };

  const handleSingleWhatsApp = async (row: TaskRowRecord) => {
    const adminFixed = activeBatch?.whatsappMessage?.trim();
    if (adminFixed) {
      const num = formatWhatsAppNumber(row.whatsapp || row.phone);
      if (num) {
        const text = adminFixed.replace(/\{name\}/gi, row.name || 'Customer');
        const url = buildSafeWhatsAppUrl(num, text);
        if (url) {
          window.open(url, '_blank', 'noopener,noreferrer');
          if (row.status === 'New Lead') {
            await empPost('/employee/tasks/bulk-contacted', { rowIds: [row._id] });
            qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
          }
          return;
        }
      }
    }

    const prefs = getSavedWhatsAppPrefs();
    if (prefs.directOpen) {
      const num = formatWhatsAppNumber(row.whatsapp || row.phone);
      if (num) {
        const text = prefs.template.replace(/\{name\}/gi, row.name || 'Customer');
        const url = buildSafeWhatsAppUrl(num, text);
        if (url) {
          window.open(url, '_blank', 'noopener,noreferrer');
          if (row.status === 'New Lead') {
            await empPost('/employee/tasks/bulk-contacted', { rowIds: [row._id] });
            qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
          }
          return;
        }
      }
    }
    setWaLeads([row]);
  };

  const openFollowUpModal = (row: TaskRowRecord) => {
    setFollowUpRow(row);
    setFuDate(row.followUpDate || new Date().toISOString().slice(0, 10));
    setFuTime(row.followUpTime || '11:00');
    setFuRemark('');
  };

  const canShareTasks = employee?.permissions?.includes('shareTasks');

  if (batchesLoading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Batch Selector */}
      <div className="bg-white rounded-2xl border border-sky-200 p-4 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="text-[11px] font-bold uppercase text-slate-400 block">
                Assigned Task Batch
              </label>
              <select
                value={selectedBatchId}
                onChange={(e) => {
                  setSelectedBatchId(e.target.value);
                  setPage(1);
                  setSelectedIds([]);
                }}
                className="h-10 rounded-xl border border-sky-200 bg-sky-50/40 px-3 text-sm font-bold text-slate-900 min-w-[260px]"
              >
                {batches.length === 0 && <option value="">No batches assigned</option>}
                {batches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.title} ({b.doneCount}/{b.rowCount}) — {b.status}
                  </option>
                ))}
              </select>
            </div>

            {activeBatch && (
              <div className="flex items-center gap-2 pt-4">
                <Badge className="bg-sky-100 text-sky-900">
                  {activeBatch.doneCount} / {activeBatch.rowCount} Done
                </Badge>
                <Badge
                  variant="outline"
                  className={
                    isLocked ? 'border-emerald-300 text-emerald-700 bg-emerald-50' : ''
                  }
                >
                  {activeBatch.status}
                </Badge>
              </div>
            )}
          </div>

          {activeBatch && (
            <div className="flex flex-wrap items-center gap-2">
              {activeBatch.whatsappMessage && (
                <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px]">
                  ✓ Admin Fixed WA Msg
                </Badge>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setWaConfigOpen(true)}
                className="border-emerald-200 text-emerald-800 hover:bg-emerald-50"
              >
                <MessageCircle className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
                WhatsApp Msg
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => resyncMutation.mutate()}
                disabled={resyncMutation.isPending || isLocked}
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${resyncMutation.isPending ? 'animate-spin' : ''}`} />
                Resync Columns
              </Button>
              {canShareTasks && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setTransferOpen(true)}
                  disabled={isLocked}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5 mr-1.5 text-sky-600" />
                  Transfer Multiple
                </Button>
              )}
              {!isLocked && (
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => {
                    if (confirm(`Submit "${activeBatch.title}" to Admin? This locks further edits until reopened.`)) {
                      submitBatchMutation.mutate();
                    }
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                  Submit Task to Admin
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Filters */}
        {selectedBatchId && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search name, phone, city, concern, remark..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-md border border-slate-200 px-2.5 text-xs font-semibold"
            >
              <option value="All">Status: All</option>
              <option value="Open">Open (Pending)</option>
              <option value="Completed">Completed</option>
              {TASK_STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <Input
              type="date"
              value={followUpFrom}
              onChange={(e) => {
                setFollowUpFrom(e.target.value);
                setPage(1);
              }}
              title="Follow-up From Date"
              className="text-xs"
            />
            <Input
              type="date"
              value={followUpTo}
              onChange={(e) => {
                setFollowUpTo(e.target.value);
                setPage(1);
              }}
              title="Follow-up To Date"
              className="text-xs"
            />

            <div className="flex gap-2">
              <Input
                type="time"
                value={followUpTime}
                onChange={(e) => {
                  setFollowUpTime(e.target.value);
                  setPage(1);
                }}
                className="text-xs"
              />
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="h-10 rounded-md border border-slate-200 px-2 text-xs font-semibold"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-sky-900 text-white rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-md">
          <span className="text-xs font-bold">
            {selectedIds.length} lead(s) selected (Tip: Hold Shift + Click to select ranges)
          </span>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="bg-emerald-500 hover:bg-emerald-600 text-white"
              onClick={() => setWaLeads(rows.filter((r) => selectedIds.includes(r._id)))}
            >
              <MessageCircle className="h-3.5 w-3.5 mr-1.5" />
              WhatsApp Selected ({selectedIds.length})
            </Button>
            {canShareTasks && (
              <Button
                size="sm"
                variant="outline"
                className="bg-white/10 text-white border-white/30 hover:bg-white/20"
                onClick={() => setTransferOpen(true)}
                disabled={isLocked}
              >
                <ArrowRightLeft className="h-3.5 w-3.5 mr-1.5" />
                Transfer Selected
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="text-white hover:bg-white/10"
              onClick={() => setSelectedIds([])}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* High-Volume CRM Table */}
      {selectedBatchId && (
        <div className="bg-white rounded-2xl border border-sky-200 shadow-2xs overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-sky-50/80 border-b border-sky-200 text-slate-600 uppercase">
              <tr>
                <th className="px-3 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && rows.every((r) => selectedIds.includes(r._id))}
                    onChange={(e) => handleSelectPage(e.target.checked)}
                    title="Select Page"
                  />
                </th>
                <th className="px-3 py-3">Sr</th>
                {showLeadCol && (
                  <th className="px-3 py-3 min-w-[160px]">
                    {hasRealNames && hasLocation
                      ? 'Lead & Location'
                      : hasRealNames
                      ? 'Lead Name'
                      : 'Location'}
                  </th>
                )}
                <th className="px-3 py-3 min-w-[140px]">Contact / WA</th>
                {hasEmail && <th className="px-3 py-3 min-w-[170px]">Email</th>}
                {hasConcern && <th className="px-3 py-3 min-w-[140px]">Concern / Inquiry</th>}
                <th className="px-3 py-3 min-w-[155px]">Status</th>
                <th className="px-3 py-3 min-w-[200px]">Add Remark (Appends)</th>
                <th className="px-3 py-3 min-w-[140px]">Follow-up</th>
                <th className="px-3 py-3 min-w-[150px]">Convert</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rowsLoading ? (
                <tr>
                  <td colSpan={totalCols} className="py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-sky-600" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={totalCols} className="py-12 text-center text-slate-400">
                    No matching leads found in this batch.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => {
                  const isRealName = row.name && !/^Lead #\d+$/.test(row.name.trim());
                  const locationStr = [row.city, row.state, row.pincode].filter(Boolean).join(', ');
                  return (
                  <tr
                    key={row._id}
                    className={`hover:bg-sky-50/40 ${row.isCompleted ? 'bg-emerald-50/20' : ''}`}
                  >
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(row._id)}
                        onChange={(e) =>
                          handleRowCheckbox(idx, row._id, (e.nativeEvent as MouseEvent).shiftKey)
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-500">{row.srNo}</td>
                    {showLeadCol && (
                      <td className="px-3 py-2.5">
                        {isRealName && <p className="font-bold text-slate-900">{row.name}</p>}
                        {locationStr && (
                          <p className="text-[11px] text-slate-500">{locationStr}</p>
                        )}
                        {row.transferredFrom?.employeeName && (
                          <span className="inline-block mt-0.5 text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded">
                            From: {row.transferredFrom.employeeName}
                          </span>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2.5">
                      {(row.phone || row.whatsapp) && (
                        <p className="font-semibold text-slate-800">{row.phone || row.whatsapp}</p>
                      )}
                      {(row.whatsapp || row.phone) && (
                        <button
                          type="button"
                          onClick={() => handleSingleWhatsApp(row)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                        >
                          <MessageCircle className="h-3 w-3" /> WhatsApp
                        </button>
                      )}
                    </td>
                    {hasEmail && (
                      <td className="px-3 py-2.5">
                        {row.email ? (
                          <button
                            type="button"
                            onClick={() => setEmailLead(row)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline text-left break-all"
                            title="Click to compose email with To/From & PDF attachments"
                          >
                            <Mail className="h-3.5 w-3.5 shrink-0" />
                            <span>{row.email}</span>
                          </button>
                        ) : null}
                      </td>
                    )}
                    {hasConcern && (
                      <td className="px-3 py-2.5 text-slate-700 max-w-[180px]">
                        <p className="line-clamp-2">{row.concern || ''}</p>
                      </td>
                    )}
                    <td className="px-3 py-2.5">
                      <select
                        disabled={isLocked}
                        value={row.status}
                        onChange={(e) => {
                          const next = e.target.value as TaskStatusOption;
                          if (next === 'Follow-up Required') {
                            openFollowUpModal(row);
                          } else {
                            updateRowMutation.mutate({ rowId: row._id, payload: { status: next } });
                          }
                        }}
                        className="w-full h-8 rounded-lg border border-slate-200 px-2 text-xs font-semibold bg-white"
                      >
                        {TASK_STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="space-y-1">
                        <Input
                          disabled={isLocked}
                          placeholder="Type remark & Enter..."
                          value={remarkDrafts[row._id] ?? ''}
                          onChange={(e) =>
                            setRemarkDrafts((prev) => ({ ...prev, [row._id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (remarkDrafts[row._id] || '').trim()) {
                              const text = remarkDrafts[row._id].trim();
                              setRemarkDrafts((prev) => ({ ...prev, [row._id]: '' }));
                              updateRowMutation.mutate({
                                rowId: row._id,
                                payload: { newRemark: text },
                              });
                            }
                          }}
                          onBlur={() => {
                            const text = (remarkDrafts[row._id] || '').trim();
                            if (text) {
                              setRemarkDrafts((prev) => ({ ...prev, [row._id]: '' }));
                              updateRowMutation.mutate({
                                rowId: row._id,
                                payload: { newRemark: text },
                              });
                            }
                          }}
                          className="h-8 text-xs"
                        />
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] text-slate-500 truncate max-w-[135px]">
                            {row.latestRemark || 'No remarks'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setHistoryRow(row)}
                            className="text-[10px] font-bold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded hover:bg-sky-100 shrink-0 inline-flex items-center gap-0.5"
                          >
                            <History className="h-2.5 w-2.5" /> {row.remarks?.length || 0}
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => openFollowUpModal(row)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-sky-50 text-[11px] font-semibold"
                      >
                        <CalendarClock className="h-3 w-3 text-amber-600" />
                        {row.followUpDate
                          ? `${row.followUpDate} ${row.followUpTime || ''}`
                          : 'Set Follow-up'}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      {row.convertedTo?.module ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge className="bg-emerald-100 text-emerald-800 text-[10px]">
                            ✓ {row.convertedTo.module}
                          </Badge>
                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Revert conversion for "${row.name}" back to active lead?`)) {
                                  unconvertMutation.mutate(row._id);
                                }
                              }}
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded"
                              title="Revert conversion back to active lead"
                            >
                              <Undo2 className="h-2.5 w-2.5" /> Revert
                            </button>
                          )}
                        </div>
                      ) : (
                        <select
                          disabled={isLocked}
                          defaultValue=""
                          onChange={(e) => {
                            const mod = e.target.value as 'customers' | 'inquiries' | 'distributors';
                            if (mod) {
                              convertMutation.mutate({ rowId: row._id, targetModule: mod });
                              e.target.value = '';
                            }
                          }}
                          className="h-8 rounded-lg border border-slate-200 px-2 text-xs bg-white"
                        >
                          <option value="">Convert →</option>
                          <option value="customers">Customers / Orders</option>
                          <option value="inquiries">Inquiries / Appts</option>
                          <option value="distributors">Distributors</option>
                        </select>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex gap-1">
                        <Link href={`/employee/tasks/${row._id}`}>
                          <Button variant="ghost" size="sm" title="View Detail">
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                        <Link href={`/employee/tasks/${row._id}/edit`}>
                          <Button variant="ghost" size="sm" title="Full Edit">
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Pagination */}
          {rowsData && rowsData.pages > 1 && (
            <div className="p-3 border-t flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {page} of {rowsData.pages} ({rowsData.total} total leads)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= rowsData.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Follow-up Modal */}
      {followUpRow && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-slate-900">
                Schedule Follow-up — {followUpRow.name}
              </h3>
              <button type="button" onClick={() => setFollowUpRow(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Follow-up Date</Label>
                <Input type="date" value={fuDate} onChange={(e) => setFuDate(e.target.value)} />
              </div>
              <div>
                <Label>Follow-up Time</Label>
                <Input type="time" value={fuTime} onChange={(e) => setFuTime(e.target.value)} />
              </div>
            </div>
            <div>
              <Label>Add New Remark</Label>
              <Textarea
                rows={2}
                placeholder="Call outcome or next follow-up note..."
                value={fuRemark}
                onChange={(e) => setFuRemark(e.target.value)}
              />
            </div>
            <div>
              <Label className="mb-1.5 block">Remark History</Label>
              <TaskRemarkHistoryList remarks={followUpRow.remarks} />
            </div>
            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t">
              {followUpRow.followUpDate ? (
                <Button
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  onClick={() => {
                    updateRowMutation.mutate({
                      rowId: followUpRow._id,
                      payload: { removeFollowUp: true, newRemark: fuRemark || undefined },
                    });
                    setFollowUpRow(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Remove Follow-up
                </Button>
              ) : (
                <div />
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setFollowUpRow(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    updateRowMutation.mutate({
                      rowId: followUpRow._id,
                      payload: {
                        status: 'Follow-up Required',
                        followUpDate: fuDate,
                        followUpTime: fuTime,
                        newRemark: fuRemark || undefined,
                      },
                    });
                    setFollowUpRow(null);
                  }}
                >
                  Save Follow-up
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Remark History View Modal */}
      {historyRow && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-slate-900">
                Remark History — {historyRow.name}
              </h3>
              <button type="button" onClick={() => setHistoryRow(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <TaskRemarkHistoryList remarks={historyRow.remarks} />
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setHistoryRow(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Composer Modal */}
      <EmployeeWhatsAppModal
        open={!!waLeads || waConfigOpen}
        onClose={() => {
          setWaLeads(null);
          setWaConfigOpen(false);
        }}
        leads={waLeads || []}
        batchFixedMessage={activeBatch?.whatsappMessage}
        onMarkContacted={async (rowIds) => {
          await empPost('/employee/tasks/bulk-contacted', { rowIds });
          qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
        }}
      />

      {/* Email Composer Modal */}
      <EmployeeEmailModal
        open={!!emailLead}
        onClose={() => setEmailLead(null)}
        lead={emailLead}
        onSent={() => {
          qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
        }}
      />

      {/* Bulk Transfer Modal */}
      <TransferTaskLeadsModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        sourceBatchId={selectedBatchId}
        selectedRowIds={selectedIds}
        totalRowsInBatch={activeBatch?.rowCount || 200}
        onSuccess={() => {
          setSelectedIds([]);
          qc.invalidateQueries({ queryKey: ['employee-batch-rows', selectedBatchId] });
          qc.invalidateQueries({ queryKey: ['employee-task-batches'] });
        }}
      />
    </div>
  );
}

export default function EmployeeTasksPage() {
  return (
    <EmployeePermissionGuard module="tasks">
      <Suspense fallback={<div className="p-8 text-center">Loading tasks...</div>}>
        <TasksCRMContent />
      </Suspense>
    </EmployeePermissionGuard>
  );
}
