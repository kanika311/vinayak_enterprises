'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Edit2, Phone, Mail, MapPin, CalendarClock } from 'lucide-react';
import { empGet } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { TaskRemarkHistoryList } from '@/components/employee/task-remark-history-list';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { TaskRowRecord } from '@/types/employee';

export default function TaskRowDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const { data: row, isLoading } = useQuery({
    queryKey: ['employee-task-row', id],
    queryFn: () => empGet<TaskRowRecord>(`/employee/tasks/rows/${id}`),
  });

  return (
    <EmployeePermissionGuard module="tasks">
      {isLoading || !row ? (
        <div className="p-10 text-center text-sm text-slate-500">Loading lead details...</div>
      ) : (
        <div className="max-w-4xl space-y-5">
          <div className="flex items-center justify-between">
            <Link href="/employee/tasks">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to My Tasks
              </Button>
            </Link>
            <Link href={`/employee/tasks/${row._id}/edit`}>
              <Button size="sm" className="bg-sky-600 hover:bg-sky-700 text-white">
                <Edit2 className="h-4 w-4 mr-1.5" /> Edit Lead &amp; Remarks
              </Button>
            </Link>
          </div>

          <div className="bg-white rounded-2xl border border-sky-200 p-6 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
              <div>
                <p className="text-xs font-bold text-slate-400">Sr #{row.srNo}</p>
                <h1 className="text-2xl font-extrabold text-slate-900">{row.name}</h1>
                <p className="text-sm text-slate-600 mt-1">{row.concern || 'General Product Inquiry'}</p>
              </div>
              <Badge className="bg-sky-100 text-sky-900 text-sm px-3 py-1">{row.status}</Badge>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              <div className="flex items-center gap-2 text-slate-700">
                <Phone className="h-4 w-4 text-sky-600" />
                <span>{row.phone || row.whatsapp || '—'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Mail className="h-4 w-4 text-sky-600" />
                <span>{row.email || '—'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <MapPin className="h-4 w-4 text-sky-600" />
                <span>{[row.city, row.state, row.pincode].filter(Boolean).join(', ') || '—'}</span>
              </div>
            </div>

            {row.followUpDate && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center gap-2">
                <CalendarClock className="h-4 w-4" />
                Follow-up Scheduled: {row.followUpDate} {row.followUpTime || ''}
              </div>
            )}

            <div className="pt-2">
              <h2 className="font-bold text-sm text-slate-800 mb-3">
                Chronological Remark Audit History ({row.remarks?.length || 0})
              </h2>
              <TaskRemarkHistoryList remarks={row.remarks} />
            </div>
          </div>
        </div>
      )}
    </EmployeePermissionGuard>
  );
}
