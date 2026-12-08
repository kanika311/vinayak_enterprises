'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { empGet } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export default function EmployeeCustomersPage() {
  const [search, setSearch] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['employee-customers', search],
    queryFn: () =>
      empGet<{
        customers: {
          _id: string;
          name: string;
          company: string;
          email: string;
          phone?: string;
          type: string;
          address?: { city?: string; state?: string };
        }[];
        total: number;
      }>('/employee/customers', { search: search || undefined }),
  });

  return (
    <EmployeePermissionGuard module="customers">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Customers &amp; Distributors</h1>
            <p className="text-xs text-slate-500">Total records: {data?.total || 0}</p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search customers..."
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
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Company / Institution</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={5} className="p-8 text-center">Loading...</td></tr>
              ) : (data?.customers || []).map((c) => (
                <tr key={c._id}>
                  <td className="px-4 py-3 font-bold text-slate-900">{c.name}</td>
                  <td className="px-4 py-3">{c.company}</td>
                  <td className="px-4 py-3">{c.phone || c.email}</td>
                  <td className="px-4 py-3">{[c.address?.city, c.address?.state].filter(Boolean).join(', ') || '—'}</td>
                  <td className="px-4 py-3 capitalize"><Badge variant="outline">{c.type}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </EmployeePermissionGuard>
  );
}
