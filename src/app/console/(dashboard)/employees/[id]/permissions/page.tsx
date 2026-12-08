'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Shield, Save, CheckCircle2, Loader2 } from 'lucide-react';
import { apiGet, apiPut } from '@/lib/api';
import { ADMIN_BASE } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/admin/page-header';
import { LoadingSpinner } from '@/components/admin/loading';
import { EMPLOYEE_MODULE_LIST, type EmployeeUser } from '@/types/employee';

export default function EmployeePermissionsPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [savedBanner, setSavedBanner] = useState(false);

  const { data: employee, isLoading } = useQuery({
    queryKey: ['admin-employee', id],
    queryFn: () => apiGet<EmployeeUser>(`/admin/employees/${id}`),
  });

  useEffect(() => {
    if (employee?.permissions) {
      setSelected(employee.permissions);
    }
  }, [employee]);

  const saveMutation = useMutation({
    mutationFn: () => apiPut(`/admin/employees/${id}/permissions`, { permissions: selected }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-employee', id] });
      qc.invalidateQueries({ queryKey: ['admin-employees'] });
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3000);
    },
  });

  const toggleModule = (key: string) => {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center gap-3">
        <Link href={`${ADMIN_BASE}/employees`}>
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1" /> Back to Employees
          </Button>
        </Link>
      </div>

      <PageHeader
        title={`Module Permissions — ${employee?.name || ''}`}
        description="Toggle which Vinayak Enterprises Employee Portal modules this employee can access. Enforced on both API and UI guards."
      >
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelected(EMPLOYEE_MODULE_LIST.map((m) => m.key))}
          >
            Select All
          </Button>
          <Button variant="outline" size="sm" onClick={() => setSelected(['dashboard', 'tasks'])}>
            Minimal (Tasks Only)
          </Button>
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save Permissions
          </Button>
        </div>
      </PageHeader>

      {savedBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          Permissions updated and enforced immediately.
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        {EMPLOYEE_MODULE_LIST.map((mod) => {
          const active = selected.includes(mod.key);
          return (
            <button
              key={mod.key}
              type="button"
              onClick={() => toggleModule(mod.key)}
              className={`p-4 rounded-xl border text-left transition-all flex items-start justify-between gap-3 ${
                active
                  ? 'bg-blue-50/70 border-[#1a3a6b] shadow-xs'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <Shield className={`h-4 w-4 ${active ? 'text-[#1a3a6b]' : 'text-slate-400'}`} />
                  <span className="font-bold text-sm text-slate-900">{mod.label}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{mod.description}</p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  active ? 'bg-[#1a3a6b] text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {active ? 'Allowed' : 'Blocked'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
