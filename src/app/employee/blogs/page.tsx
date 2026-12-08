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
import type { Blog } from '@/types';

export default function EmployeeBlogsPage() {
  const qc = useQueryClient();
  const { employee } = useEmployee();
  const [search, setSearch] = useState('');

  const canCreate = Boolean(employee?.permissions?.includes('blogsCreate'));
  const canEdit = Boolean(employee?.permissions?.includes('blogsEdit'));
  const canDelete = Boolean(employee?.permissions?.includes('blogsDelete'));

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Blog | null>(null);
  const [form, setForm] = useState({
    title: '',
    category: 'Lab Guide',
    status: 'draft' as 'draft' | 'published',
    excerpt: '',
    content: '',
    tags: '',
  });
  const [formError, setFormError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['employee-blogs', search],
    queryFn: () =>
      empGet<{ blogs: Blog[]; total: number }>('/employee/blogs', { search: search || undefined }),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: form.title,
        category: form.category,
        status: form.status,
        excerpt: form.excerpt,
        content: form.content,
        tags: form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };
      if (editing) {
        return empPut(`/employee/blogs/${editing._id}`, payload);
      }
      return empPost('/employee/blogs', payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-blogs'] });
      setModalOpen(false);
      setEditing(null);
      setFormError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      setFormError(err?.response?.data?.message || 'Failed to save blog post'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => empDelete(`/employee/blogs/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employee-blogs'] }),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      category: 'Lab Guide',
      status: 'draft',
      excerpt: '',
      content: '',
      tags: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (b: Blog) => {
    setEditing(b);
    setForm({
      title: b.title,
      category: b.category || 'Lab Guide',
      status: b.status || 'draft',
      excerpt: b.excerpt || '',
      content: b.content || '',
      tags: (b.tags || []).join(', '),
    });
    setFormError('');
    setModalOpen(true);
  };

  return (
    <EmployeePermissionGuard module="blogs">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Blogs &amp; Lab Guides</h1>
            <p className="text-xs text-slate-500">Manage Vinayak Enterprises articles ({data?.total || 0})</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search blog title..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 bg-white"
              />
            </div>
            {canCreate && (
              <Button onClick={openCreate} className="bg-sky-600 hover:bg-sky-700 text-white">
                <Plus className="h-4 w-4 mr-1.5" /> New Blog Post
              </Button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-sky-200 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-sky-50 border-b text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
                {(canEdit || canDelete) && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center">
                    Loading...
                  </td>
                </tr>
              ) : (
                (data?.blogs || []).map((b) => (
                  <tr key={b._id} className="hover:bg-sky-50/30">
                    <td className="px-4 py-3 font-bold text-slate-900 max-w-md truncate">{b.title}</td>
                    <td className="px-4 py-3">{b.category || 'Lab Guide'}</td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          b.status === 'published'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }
                      >
                        {b.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">{new Date(b.createdAt).toLocaleDateString('en-IN')}</td>
                    {(canEdit || canDelete) && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          {canEdit && (
                            <Button variant="ghost" size="sm" onClick={() => openEdit(b)} title="Edit Blog">
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                if (confirm(`Delete blog "${b.title}"?`)) {
                                  deleteMutation.mutate(b._id);
                                }
                              }}
                              title="Delete Blog"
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

        {/* Create / Edit Blog Modal */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="font-bold text-lg text-slate-900">
                  {editing ? `Edit Blog — ${editing.title}` : 'Create New Blog Post'}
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
                <div className="sm:col-span-2">
                  <Label>Blog Title *</Label>
                  <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div>
                  <Label>Category</Label>
                  <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                </div>
                <div>
                  <Label>Status</Label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as 'draft' | 'published' })}
                    className="w-full h-10 rounded-md border border-slate-200 px-3 text-sm mt-1"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                  </select>
                </div>
              </div>
              <div>
                <Label>Excerpt</Label>
                <Textarea
                  rows={2}
                  value={form.excerpt}
                  onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                />
              </div>
              <div>
                <Label>Content * (HTML or Plain Text)</Label>
                <Textarea
                  rows={6}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                />
              </div>
              <div>
                <Label>Tags (comma-separated)</Label>
                <Input
                  placeholder="microscopes, anatomy, lab guide"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  className="bg-sky-600 hover:bg-sky-700 text-white"
                  disabled={!form.title || !form.content || saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                >
                  {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {editing ? 'Save Changes' : 'Create Blog Post'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </EmployeePermissionGuard>
  );
}
