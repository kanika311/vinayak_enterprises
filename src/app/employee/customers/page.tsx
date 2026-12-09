'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Plus, Edit2, Trash2, Loader2, X } from 'lucide-react';
import { empGet, empPost, empPut, empDelete } from '@/lib/employee-api';
import { EmployeePermissionGuard } from '@/components/employee/employee-context';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface CustomerItem {
  _id: string;
  name: string;
  company: string;
  email: string;
  phone?: string;
  type: 'customer' | 'dealer' | 'distributor' | 'institution' | 'school' | 'college';
  address?: { street?: string; city?: string; state?: string; zipCode?: string; country?: string };
  contactPerson?: string;
  notes?: string;
}

const CUSTOMER_TYPES = ['customer', 'dealer', 'distributor', 'institution', 'school', 'college'] as const;

export default function EmployeeCustomersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerItem | null>(null);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    type: 'customer' as CustomerItem['type'],
    street: '',
    city: '',
    state: '',
    zipCode: '',
    contactPerson: '',
    notes: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['employee-customers', search],
    queryFn: () =>
      empGet<{ customers: CustomerItem[]; total: number }>('/employee/customers', {
        search: search || undefined,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name,
        company: form.company,
        email: form.email,
        phone: form.phone,
        type: form.type,
        contactPerson: form.contactPerson,
        notes: form.notes,
        address: {
          street: form.street,
          city: form.city,
          state: form.state,
          zipCode: form.zipCode,
          country: 'India',
        },
      };
      if (editing) return empPut(`/employee/customers/${editing._id}`, payload);
      return empPost('/employee/customers', payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-customers'] });
      setModalOpen(false);
      setEditing(null);
      setFormError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      setFormError(err?.response?.data?.message || 'Failed to save customer'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => empDelete(`/employee/customers/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employee-customers'] }),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      company: '',
      email: '',
      phone: '',
      type: 'customer',
      street: '',
      city: '',
      state: '',
      zipCode: '',
      contactPerson: '',
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (c: CustomerItem) => {
    setEditing(c);
    setForm({
      name: c.name || '',
      company: c.company || '',
      email: c.email || '',
      phone: c.phone || '',
      type: c.type || 'customer',
      street: c.address?.street || '',
      city: c.address?.city || '',
      state: c.address?.state || '',
      zipCode: c.address?.zipCode || '',
      contactPerson: c.contactPerson || '',
      notes: c.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  return (
    <EmployeePermissionGuard module="customers">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Customers &amp; Distributors</h1>
            <p className="text-xs text-slate-500">Total records: {data?.total || 0}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search customers..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 bg-white"
              />
            </div>
            <Button onClick={openCreate} className="bg-sky-600 hover:bg-sky-700 text-white">
              <Plus className="h-4 w-4 mr-1.5" /> Add Customer
            </Button>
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
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center">
                    Loading...
                  </td>
                </tr>
              ) : (data?.customers || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    No customers found.
                  </td>
                </tr>
              ) : (
                (data?.customers || []).map((c) => (
                  <tr key={c._id} className="hover:bg-sky-50/30">
                    <td className="px-4 py-3 font-bold text-slate-900">{c.name}</td>
                    <td className="px-4 py-3">{c.company}</td>
                    <td className="px-4 py-3">
                      <p>{c.phone || '—'}</p>
                      {c.email && <p className="text-[11px] text-slate-400">{c.email}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {[c.address?.street, c.address?.city, c.address?.state, c.address?.zipCode]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </td>
                    <td className="px-4 py-3 capitalize">
                      <Badge variant="outline">{c.type}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(c)} title="Edit Customer">
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (confirm(`Delete customer "${c.name}"?`)) {
                              deleteMutation.mutate(c._id);
                            }
                          }}
                          title="Delete Customer"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Create / Edit Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-bold text-lg text-slate-900">
                  {editing ? `Edit Customer — ${editing.name}` : 'Add Customer / Distributor'}
                </h3>
                <button type="button" onClick={() => setModalOpen(false)}>
                  <X className="h-4 w-4" />
                </button>
              </div>
              {formError && (
                <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">
                  {formError}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <Label>Customer Name *</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <Label>Company / Institution *</Label>
                  <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
                </div>
                <div>
                  <Label>Email *</Label>
                  <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div>
                  <Label>Phone / WhatsApp</Label>
                  <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <Label>Type</Label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as CustomerItem['type'] })}
                    className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm mt-1 capitalize"
                  >
                    {CUSTOMER_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Contact Person</Label>
                  <Input
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Street / Address</Label>
                  <Input value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} />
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
                  <Label>Pincode / Zip</Label>
                  <Input value={form.zipCode} onChange={(e) => setForm({ ...form, zipCode: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>Notes / Remark History</Label>
                <Textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  className="bg-sky-600 hover:bg-sky-700 text-white"
                  disabled={!form.name || !form.company || !form.email || saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                >
                  {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {editing ? 'Save Changes' : 'Create Customer'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </EmployeePermissionGuard>
  );
}
