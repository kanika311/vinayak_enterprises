'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, ExternalLink, Upload, Loader2 } from 'lucide-react';
import employeeApi, { empGet } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface CatalogueDoc {
  _id: string;
  title: string;
  description?: string;
  file?: { url: string; filename?: string };
}

export default function EmployeeCataloguesPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const { data: catalogues = [], isLoading } = useQuery({
    queryKey: ['employee-catalogues'],
    queryFn: () => empGet<CatalogueDoc[]>('/employee/catalogues'),
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Select a PDF');
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', title.trim() || file.name.replace(/\.pdf$/i, ''));
      await employeeApi.post('/employee/catalogues/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-catalogues'] });
      setTitle('');
      setFile(null);
    },
  });

  return (
    <EmployeePermissionGuard module="catalogues">
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Product Catalogues &amp; Pricing List PDFs
            </h1>
            <p className="text-xs text-slate-500">
              Upload or share product catalogues &amp; pricing PDFs in Emails and WhatsApp
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-sky-200 p-4 flex flex-wrap items-center gap-3">
          <Input
            placeholder="Catalogue / Pricing List Title..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="max-w-xs"
          />
          <Input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="max-w-xs"
          />
          <Button
            className="bg-sky-600 hover:bg-sky-700 text-white"
            disabled={!file || uploadMutation.isPending}
            onClick={() => uploadMutation.mutate()}
          >
            {uploadMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Upload className="h-4 w-4 mr-1.5" />
            )}
            Upload PDF
          </Button>
        </div>

        {isLoading ? (
          <p className="text-sm text-slate-500">Loading catalogues...</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalogues.map((c) => (
              <div key={c._id} className="bg-white rounded-2xl border border-sky-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sky-700">
                  <FileText className="h-5 w-5 shrink-0" />
                  <h3 className="font-bold text-sm text-slate-900">{c.title}</h3>
                </div>
                {c.description && <p className="text-xs text-slate-500">{c.description}</p>}
                {c.file?.url && (
                  <a href={c.file.url} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" variant="outline" className="w-full">
                      Open PDF <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                    </Button>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </EmployeePermissionGuard>
  );
}
