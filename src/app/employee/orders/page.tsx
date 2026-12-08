'use client';

import { useQuery } from '@tanstack/react-query';
import { empGet } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { Badge } from '@/components/ui/badge';
import type { RFQ } from '@/types';

export default function EmployeeOrdersPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['employee-rfqs'],
    queryFn: () => empGet<{ rfqs: RFQ[]; total: number }>('/employee/rfqs'),
  });

  return (
    <EmployeePermissionGuard module="orders">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Orders &amp; Quote Requests (RFQs)</h1>
          <p className="text-xs text-slate-500">Institutional &amp; bulk order quotation pipeline ({data?.total || 0})</p>
        </div>
        <div className="bg-white rounded-2xl border border-sky-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-sky-50 border-b text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Client / Institution</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan={5} className="p-8 text-center">Loading...</td></tr>
              ) : (data?.rfqs || []).map((r) => (
                <tr key={r._id}>
                  <td className="px-4 py-3 font-bold text-slate-900">{r.companyName || r.name}</td>
                  <td className="px-4 py-3">{r.product?.name || r.productName || '—'}</td>
                  <td className="px-4 py-3 font-bold">{r.quantity}</td>
                  <td className="px-4 py-3">{r.phone || r.email}</td>
                  <td className="px-4 py-3"><Badge variant="outline">{r.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </EmployeePermissionGuard>
  );
}
