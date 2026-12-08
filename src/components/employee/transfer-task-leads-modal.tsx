'use client';

import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ArrowRightLeft, Loader2, X } from 'lucide-react';
import { empGet, empPost } from '@/lib/employee-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface CoEmployee {
  _id: string;
  name: string;
  email: string;
  presence: string;
}

interface CoBatch {
  _id: string;
  title: string;
  assignedTo: string;
  rowCount: number;
  doneCount: number;
}

export function TransferTaskLeadsModal({
  open,
  onClose,
  sourceBatchId,
  selectedRowIds,
  totalRowsInBatch,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  sourceBatchId: string;
  selectedRowIds: string[];
  totalRowsInBatch: number;
  onSuccess: () => void;
}) {
  const [mode, setMode] = useState<'selected' | 'range'>(
    selectedRowIds.length > 0 ? 'selected' : 'range'
  );
  const [srFrom, setSrFrom] = useState('1');
  const [srTo, setSrTo] = useState(String(Math.min(200, totalRowsInBatch || 200)));
  const [targetEmployeeId, setTargetEmployeeId] = useState('');
  const [targetBatchId, setTargetBatchId] = useState('');
  const [newBatchTitle, setNewBatchTitle] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [error, setError] = useState('');

  const { data } = useQuery({
    queryKey: ['co-employees'],
    queryFn: () => empGet<{ employees: CoEmployee[]; batches: CoBatch[] }>('/employee/co-employees'),
    enabled: open,
  });

  const transferMutation = useMutation({
    mutationFn: () =>
      empPost<{ transferredCount: number }>('/employee/tasks/transfer', {
        targetEmployeeId,
        targetBatchId: targetBatchId || undefined,
        newBatchTitle: newBatchTitle || undefined,
        sourceBatchId,
        rowIds: mode === 'selected' ? selectedRowIds : undefined,
        srFrom: mode === 'range' ? Number(srFrom) : undefined,
        srTo: mode === 'range' ? Number(srTo) : undefined,
        transferNote,
      }),
    onSuccess: () => {
      onSuccess();
      onClose();
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setError(err?.response?.data?.message || 'Transfer failed');
    },
  });

  if (!open) return null;

  const empBatches = (data?.batches || []).filter((b) => b.assignedTo === targetEmployeeId);

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-sky-600" />
            Transfer Leads to Co-Employee
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">{error}</div>
        )}

        {/* Mode toggle */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('selected')}
            disabled={selectedRowIds.length === 0}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold border ${
              mode === 'selected'
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-slate-50 text-slate-600 border-slate-200 disabled:opacity-50'
            }`}
          >
            Selected Rows ({selectedRowIds.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('range')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold border ${
              mode === 'range'
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}
          >
            Bulk Sr # Range (e.g., 1 to 200+)
          </button>
        </div>

        {mode === 'range' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>From Sr #</Label>
              <Input type="number" value={srFrom} onChange={(e) => setSrFrom(e.target.value)} />
            </div>
            <div>
              <Label>To Sr #</Label>
              <Input type="number" value={srTo} onChange={(e) => setSrTo(e.target.value)} />
            </div>
          </div>
        )}

        <div>
          <Label>Target Employee *</Label>
          <select
            value={targetEmployeeId}
            onChange={(e) => {
              setTargetEmployeeId(e.target.value);
              setTargetBatchId('');
            }}
            className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm mt-1"
          >
            <option value="">-- Select Co-Employee --</option>
            {(data?.employees || []).map((emp) => (
              <option key={emp._id} value={emp._id}>
                {emp.name} ({emp.presence})
              </option>
            ))}
          </select>
        </div>

        {targetEmployeeId && (
          <div>
            <Label>Destination Batch</Label>
            <select
              value={targetBatchId}
              onChange={(e) => setTargetBatchId(e.target.value)}
              className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm mt-1"
            >
              <option value="">+ Create New Transferred Batch</option>
              {empBatches.map((b) => (
                <option key={b._id} value={b._id}>
                  Existing: {b.title} ({b.doneCount}/{b.rowCount})
                </option>
              ))}
            </select>
          </div>
        )}

        {!targetBatchId && (
          <div>
            <Label>New Batch Title (optional)</Label>
            <Input
              placeholder="e.g., Transferred Ambala Leads Batch"
              value={newBatchTitle}
              onChange={(e) => setNewBatchTitle(e.target.value)}
            />
          </div>
        )}

        <div>
          <Label>Transfer Note (preserves 100% remark history)</Label>
          <Textarea
            rows={2}
            placeholder="Reason or context for receiving employee..."
            value={transferNote}
            onChange={(e) => setTransferNote(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!targetEmployeeId || transferMutation.isPending}
            onClick={() => transferMutation.mutate()}
          >
            {transferMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Transfer Leads
          </Button>
        </div>
      </div>
    </div>
  );
}
