'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Save, Trash2, Loader2 } from 'lucide-react';
import { empGet, empPut } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { TaskRemarkHistoryList } from '@/components/employee/task-remark-history-list';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { TASK_STATUS_OPTIONS, type TaskRowRecord, type TaskStatusOption } from '@/types/employee';

export default function TaskRowEditPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const router = useRouter();
  const qc = useQueryClient();

  const { data: row, isLoading } = useQuery({
    queryKey: ['employee-task-row', id],
    queryFn: () => empGet<TaskRowRecord>(`/employee/tasks/rows/${id}`),
  });

  const [form, setForm] = useState({
    name: '',
    phone: '',
    whatsapp: '',
    email: '',
    city: '',
    state: '',
    pincode: '',
    concern: '',
    status: 'New Lead' as TaskStatusOption,
    followUpDate: '',
    followUpTime: '',
    newRemark: '',
  });

  useEffect(() => {
    if (row) {
      setForm({
        name: row.name || '',
        phone: row.phone || '',
        whatsapp: row.whatsapp || '',
        email: row.email || '',
        city: row.city || '',
        state: row.state || '',
        pincode: row.pincode || '',
        concern: row.concern || '',
        status: row.status,
        followUpDate: row.followUpDate || '',
        followUpTime: row.followUpTime || '',
        newRemark: '',
      });
    }
  }, [row]);

  const saveMutation = useMutation({
    mutationFn: (removeFollowUp: boolean) =>
      empPut(`/employee/tasks/rows/${id}`, {
        ...form,
        removeFollowUp,
        newRemark: form.newRemark.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-task-row', id] });
      qc.invalidateQueries({ queryKey: ['employee-batch-rows'] });
      router.push(`/employee/tasks/${id}`);
    },
  });

  return (
    <EmployeePermissionGuard module="tasks">
      {isLoading || !row ? (
        <div className="p-10 text-center text-sm text-slate-500">Loading editor...</div>
      ) : (
        <div className="max-w-4xl space-y-5">
          <div className="flex items-center justify-between">
            <Link href={`/employee/tasks/${id}`}>
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Detail
              </Button>
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-sky-200 p-6 shadow-2xs space-y-5">
            <h1 className="text-xl font-extrabold text-slate-900">
              Update Lead — {row.name} (Sr #{row.srNo})
            </h1>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label>Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <Label>Status</Label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatusOption })}
                  className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm mt-1"
                >
                  {TASK_STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Phone</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <Label>WhatsApp</Label>
                <Input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
              </div>
              <div>
                <Label>Email</Label>
                <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <Label>Concern / Product Inquiry</Label>
                <Input value={form.concern} onChange={(e) => setForm({ ...form, concern: e.target.value })} />
              </div>
              <div>
                <Label>City</Label>
                <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div>
                <Label>State</Label>
                <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              </div>
              <div>
                <Label>Follow-up Date</Label>
                <Input
                  type="date"
                  value={form.followUpDate}
                  onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
                />
              </div>
              <div>
                <Label>Follow-up Time</Label>
                <Input
                  type="time"
                  value={form.followUpTime}
                  onChange={(e) => setForm({ ...form, followUpTime: e.target.value })}
                />
              </div>
            </div>

            <div>
              <Label>Append New Remark (does not overwrite history)</Label>
              <Textarea
                rows={3}
                placeholder="Write call notes or follow-up update..."
                value={form.newRemark}
                onChange={(e) => setForm({ ...form, newRemark: e.target.value })}
              />
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t">
              {row.followUpDate ? (
                <Button
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  onClick={() => saveMutation.mutate(true)}
                  disabled={saveMutation.isPending}
                >
                  <Trash2 className="h-4 w-4 mr-1.5" /> Remove Follow-up
                </Button>
              ) : (
                <div />
              )}
              <Button
                className="bg-sky-600 hover:bg-sky-700 text-white"
                onClick={() => saveMutation.mutate(false)}
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save Update
              </Button>
            </div>

            <div className="pt-4 border-t">
              <h2 className="font-bold text-sm text-slate-800 mb-3">Full Remark History</h2>
              <TaskRemarkHistoryList remarks={row.remarks} />
            </div>
          </div>
        </div>
      )}
    </EmployeePermissionGuard>
  );
}
