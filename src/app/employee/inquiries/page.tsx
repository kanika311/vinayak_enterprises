'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { empGet } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export default function EmployeeInquiriesPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['employee-inquiries', search],
    queryFn: () =>
      empGet<{
        inquiries: {
          _id: string;
          name: string;
          email: string;
          phone?: string;
          subject?: string;
          message: string;
          status: string;
          createdAt: string;
        }[];
        total: number;
      }>('/employee/inquiries', { search: search || undefined }),
  });

  return (
    <EmployeePermissionGuard module="inquiries">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Inquiries</h1>
            <p className="text-xs text-slate-500">Product &amp; bulk inquiry queue ({data?.total || 0})</p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search inquiries..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-white"
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-sky-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-sky-50 border-b text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={5} className="p-8 text-center">Loading...</td></tr>
              ) : (data?.inquiries || []).map((inq) => (
                <tr key={inq._id}>
                  <td className="px-4 py-3 font-bold text-slate-900">{inq.name}</td>
                  <td className="px-4 py-3">{inq.phone || inq.email}</td>
                  <td className="px-4 py-3 max-w-md truncate">{inq.subject || inq.message}</td>
                  <td className="px-4 py-3"><Badge variant="outline">{inq.status}</Badge></td>
                  <td className="px-4 py-3">{new Date(inq.createdAt).toLocaleDateString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </EmployeePermissionGuard>
  );
}
