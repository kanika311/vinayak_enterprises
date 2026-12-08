'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Plus, Edit2, Trash2, Loader2, X } from 'lucide-react';
import { empGet, empPost, empPut, empDelete } from '@/lib/employee-api';
import { EmployeePermissionGuard, useEmployee } from '@/components/employee/employee-context';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { Product, Category } from '@/types';

export default function EmployeeProductsPage() {
  const qc = useQueryClient();
  const { employee } = useEmployee();
  const [search, setSearch] = useState('');

  const canCreate = Boolean(employee?.permissions?.includes('productsCreate'));
  const canEdit = Boolean(employee?.permissions?.includes('productsEdit'));
  const canDelete = Boolean(employee?.permissions?.includes('productsDelete'));

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: '',
    price: '',
    priceUnit: 'piece',
    status: 'published' as 'draft' | 'published',
    shortDescription: '',
    longDescription: '',
  });
  const [formError, setFormError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['employee-products', search],
    queryFn: () =>
      empGet<{ products: Product[]; total: number }>('/employee/products', {
        search: search || undefined,
      }),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['employee-categories'],
    queryFn: () => empGet<Category[]>('/employee/categories'),
    enabled: canCreate || canEdit,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        price: form.price ? Number(form.price) : undefined,
      };
      if (editing) {
        return empPut(`/employee/products/${editing._id}`, payload);
      }
      return empPost('/employee/products', payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-products'] });
      setModalOpen(false);
      setEditing(null);
      setFormError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      setFormError(err?.response?.data?.message || 'Failed to save product'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => empDelete(`/employee/products/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employee-products'] }),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      sku: '',
      category: categories[0]?._id || '',
      price: '',
      priceUnit: 'piece',
      status: 'published',
      shortDescription: '',
      longDescription: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      category: typeof p.category === 'object' ? p.category?._id : p.category,
      price: p.price ? String(p.price) : '',
      priceUnit: p.priceUnit || 'piece',
      status: p.status || 'published',
      shortDescription: p.shortDescription || '',
      longDescription: p.longDescription || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  return (
    <EmployeePermissionGuard module="products">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Vinayak Enterprises Product Catalog</h1>
            <p className="text-xs text-slate-500">
              Quick reference &amp; catalog management ({data?.total || 0} products)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search product or SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 bg-white"
              />
            </div>
            {canCreate && (
              <Button onClick={openCreate} className="bg-sky-600 hover:bg-sky-700 text-white">
                <Plus className="h-4 w-4 mr-1.5" /> Add Product
              </Button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-sky-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-sky-50 border-b text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Status</th>
                {(canEdit || canDelete) && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center">
                    Loading...
                  </td>
                </tr>
              ) : (
                (data?.products || []).map((p) => (
                  <tr key={p._id} className="hover:bg-sky-50/30">
                    <td className="px-4 py-3 font-mono text-slate-500">{p.sku}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{p.name}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">
                        {typeof p.category === 'object' ? p.category?.name : p.category}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">
                      {p.price ? `₹${p.price.toLocaleString('en-IN')}` : 'Price on Request'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          p.status === 'published'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }
                      >
                        {p.status}
                      </Badge>
                    </td>
                    {(canEdit || canDelete) && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          {canEdit && (
                            <Button variant="ghost" size="sm" onClick={() => openEdit(p)} title="Edit Product">
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (confirm(`Delete product "${p.name}"?`)) {
                                  deleteMutation.mutate(p._id);
                                }
                              }}
                              title="Delete Product"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Create / Edit Product Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-bold text-lg text-slate-900">
                  {editing ? `Edit Product — ${editing.name}` : 'Create New Product'}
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
                  <Label>Product Name *</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <Label>SKU *</Label>
                  <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
                </div>
                <div>
                  <Label>Category *</Label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm mt-1"
                  >
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Status</Label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as 'draft' | 'published' })}
                    className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm mt-1"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
                <div>
                  <Label>Price (₹, optional)</Label>
                  <Input
                    type="number"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Price Unit</Label>
                  <Input
                    value={form.priceUnit}
                    onChange={(e) => setForm({ ...form, priceUnit: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label>Short Description *</Label>
                <Textarea
                  rows={2}
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                />
              </div>
              <div>
                <Label>Long Description</Label>
                <Textarea
                  rows={3}
                  value={form.longDescription}
                  onChange={(e) => setForm({ ...form, longDescription: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  className="bg-sky-600 hover:bg-sky-700 text-white"
                  disabled={!form.name || !form.sku || !form.category || !form.shortDescription || saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                >
                  {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {editing ? 'Save Changes' : 'Create Product'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </EmployeePermissionGuard>
  );
}
