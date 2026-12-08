'use client';

import { useQuery } from '@tanstack/react-query';
import { FileText, ExternalLink } from 'lucide-react';
import { empGet } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { Button } from '@/components/ui/button';

export default function EmployeeCataloguesPage() {
  const { data: catalogues = [], isLoading } = useQuery({
    queryKey: ['employee-catalogues'],
    queryFn: () =>
      empGet<{ _id: string; title: string; description?: string; fileUrl: string }[]>('/employee/catalogues'),
  });

  return (
    <EmployeePermissionGuard module="catalogues">
      <div className="space-y-4">
        <h1 className="text-xl font-extrabold text-slate-900">PDF Product Catalogues</h1>
        {isLoading ? (
          <p className="text-sm text-slate-500">Loading catalogues...</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalogues.map((c) => (
              <div key={c._id} className="bg-white rounded-2xl border border-sky-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sky-700">
                  <FileText className="h-5 w-5" />
                  <h3 className="font-bold text-sm text-slate-900">{c.title}</h3>
                </div>
                {c.description && <p className="text-xs text-slate-500">{c.description}</p>}
                <a href={c.fileUrl} target="_blank" rel="noopener noreferrer">
                  <Button size="sm" variant="outline" className="w-full">
                    Open PDF <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                  </Button>
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </EmployeePermissionGuard>
  );
}
