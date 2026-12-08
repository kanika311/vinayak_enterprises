'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Edit2, Trash2, KeyRound, ShieldCheck, CheckCircle2, Lock, Loader2, X,
} from 'lucide-react';
import { PageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { LoadingSpinner } from '@/components/admin/loading';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useAppSelector } from '@/store/hooks';

interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: string;
  permissions: string[];
  isActive: boolean;
  lastLogin?: string;
}

const ADMIN_PERMISSION_OPTIONS = [
  { key: 'dashboard:read', label: 'Dashboard' },
  { key: 'products:manage', label: 'Products' },
  { key: 'categories:manage', label: 'Categories' },
  { key: 'blogs:manage', label: 'Blogs' },
  { key: 'catalogues:manage', label: 'Catalogues' },
  { key: 'testimonials:manage', label: 'Testimonials' },
  { key: 'leads:manage', label: 'Contact Forms / Leads' },
  { key: 'rfqs:manage', label: 'Quote Requests (RFQs)' },
  { key: 'customers:manage', label: 'Customers' },
  { key: 'inquiries:manage', label: 'Inquiries' },
  { key: 'newsletter:manage', label: 'Newsletter' },
  { key: 'media:manage', label: 'Media & Videos' },
  { key: 'pages:manage', label: 'Pages & Banners' },
  { key: 'analytics:read', label: 'Analytics' },
  { key: 'employees:manage', label: 'Employees & Sessions' },
  { key: 'tasks:manage', label: 'Task Sheets' },
  { key: 'settings:manage', label: 'Site Settings' },
  { key: 'users:manage', label: 'Admin Users & Roles' },
] as const;

const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  super_admin: ADMIN_PERMISSION_OPTIONS.map((p) => p.key),
  admin: ADMIN_PERMISSION_OPTIONS.map((p) => p.key).filter((p) => p !== 'users:manage'),
  content_manager: [
    'dashboard:read',
    'products:manage',
    'categories:manage',
    'blogs:manage',
    'catalogues:manage',
    'testimonials:manage',
    'media:manage',
    'pages:manage',
  ],
  sales_executive: [
    'dashboard:read',
    'leads:manage',
    'rfqs:manage',
    'customers:manage',
    'inquiries:manage',
    'analytics:read',
    'employees:manage',
    'tasks:manage',
  ],
};

const ROLES = ['super_admin', 'admin', 'content_manager', 'sales_executive'];

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const currentAdmin = useAppSelector((s) => s.auth.admin);

  // Create / Edit Admin Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'admin',
    isActive: true,
    permissions: ROLE_DEFAULT_PERMISSIONS.admin,
  });
  const [formError, setFormError] = useState('');

  // Reset Password Modal for any Admin
  const [pwTarget, setPwTarget] = useState<AdminUser | null>(null);
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [pwError, setPwError] = useState('');

  // Change My Own Password Modal
  const [myPwOpen, setMyPwOpen] = useState(false);
  const [myPwForm, setMyPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [myPwError, setMyPwError] = useState('');
  const [myPwSuccess, setMyPwSuccess] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admins'],
    queryFn: () => apiGet<AdminUser[]>('/admins'),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        return apiPut(`/admins/${editing._id}`, {
          name: form.name,
          email: form.email,
          role: form.role,
          isActive: form.isActive,
          permissions: form.permissions,
          password: form.password.trim() || undefined,
        });
      }
      return apiPost('/admins', {
        name: form.name,
        email: form.email,
        password: form.password,
        role: form.role,
        permissions: form.permissions,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admins'] });
      setModalOpen(false);
      setEditing(null);
      setFormError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setFormError(err?.response?.data?.message || 'Failed to save admin user');
    },
  });

  const resetPwMutation = useMutation({
    mutationFn: () => {
      if (!pwTarget) throw new Error('No admin selected');
      return apiPut(`/admins/${pwTarget._id}`, { password: newAdminPassword });
    },
    onSuccess: () => {
      setPwTarget(null);
      setNewAdminPassword('');
      setPwError('');
    },
    onError: (err: { response?: { data?: { message?: string } } }) => {
      setPwError(err?.response?.data?.message || 'Failed to reset password');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/admins/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admins'] }),
  });

  const changeMyPwMutation = useMutation({
    mutationFn: () => {
      if (myPwForm.newPassword !== myPwForm.confirmPassword) {
        throw new Error('New password and confirm password do not match');
      }
      return apiPost('/auth/change-password', {
        currentPassword: myPwForm.currentPassword,
        newPassword: myPwForm.newPassword,
      });
    },
    onSuccess: () => {
      setMyPwSuccess('Your password has been updated!');
      setMyPwError('');
      setMyPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => {
        setMyPwOpen(false);
        setMyPwSuccess('');
      }, 1500);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err as Error)?.message ||
        'Failed to change password';
      setMyPwError(msg);
    },
  });

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      name: '',
      email: '',
      password: '',
      role: 'admin',
      isActive: true,
      permissions: ROLE_DEFAULT_PERMISSIONS.admin,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (admin: AdminUser) => {
    setEditing(admin);
    setForm({
      name: admin.name,
      email: admin.email,
      password: '',
      role: admin.role,
      isActive: admin.isActive,
      permissions: admin.permissions?.length
        ? admin.permissions
        : ROLE_DEFAULT_PERMISSIONS[admin.role] || [],
    });
    setFormError('');
    setModalOpen(true);
  };

  const togglePermission = (perm: string) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Users, Passwords & Permissions"
        description="Create, edit, delete admin accounts, reset passwords, and customize granular module permissions."
      >
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setMyPwError('');
              setMyPwSuccess('');
              setMyPwOpen(true);
            }}
          >
            <Lock className="mr-2 h-4 w-4 text-[#1a3a6b]" />
            Change My Password
          </Button>
          <Button onClick={openCreateModal}>
            <Plus className="mr-2 h-4 w-4" /> Create New Admin
          </Button>
        </div>
      </PageHeader>

      {isLoading ? (
        <LoadingSpinner />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Permissions</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.map((admin) => {
                const isSelf = currentAdmin?.id === admin._id;
                return (
                  <TableRow key={admin._id}>
                    <TableCell className="font-bold text-slate-900">
                      {admin.name}{' '}
                      {isSelf && (
                        <Badge className="ml-1.5 bg-blue-100 text-blue-800 text-[10px]">You</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-slate-600">{admin.email}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {admin.role.replace(/_/g, ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-semibold text-[#1a3a6b]">
                        {admin.permissions?.length || 0} / {ADMIN_PERMISSION_OPTIONS.length} modules
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          admin.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }
                      >
                        {admin.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(admin)}
                          title="Edit Admin & Permissions"
                        >
                          <Edit2 className="h-3.5 w-3.5 mr-1" /> Edit / Perms
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setPwTarget(admin);
                            setNewAdminPassword('');
                            setPwError('');
                          }}
                          title="Change Password"
                        >
                          <KeyRound className="h-3.5 w-3.5 mr-1 text-amber-600" /> Password
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isSelf}
                          onClick={() => {
                            if (confirm(`Delete admin "${admin.name}" (${admin.email})?`)) {
                              deleteMutation.mutate(admin._id);
                            }
                          }}
                          title={isSelf ? 'Cannot delete yourself' : 'Delete Admin'}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Create / Edit Admin + Permissions Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#1a3a6b]" />
                {editing ? `Edit Admin — ${editing.name}` : 'Create New Admin User'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">
                {formError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label>Full Name *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <Label>Email *</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div>
                <Label>
                  {editing ? 'New Password (leave blank to keep current)' : 'Password * (min 6 chars)'}
                </Label>
                <Input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <div>
                <Label>Role Preset</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-slate-200 px-3 text-sm mt-1 capitalize"
                  value={form.role}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setForm({
                      ...form,
                      role: nextRole,
                      permissions: ROLE_DEFAULT_PERMISSIONS[nextRole] || form.permissions,
                    });
                  }}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {editing && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                Account Active (uncheck to suspend login)
              </label>
            )}

            {/* Granular Permissions */}
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between">
                <Label>Granular Module Permissions ({form.permissions.length} selected)</Label>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    className="text-[#1a3a6b] font-semibold hover:underline"
                    onClick={() =>
                      setForm({ ...form, permissions: ADMIN_PERMISSION_OPTIONS.map((p) => p.key) })
                    }
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    className="text-slate-500 font-semibold hover:underline"
                    onClick={() => setForm({ ...form, permissions: ['dashboard:read'] })}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ADMIN_PERMISSION_OPTIONS.map((perm) => {
                  const checked = form.permissions.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-blue-50 border-[#1a3a6b] text-[#1a3a6b] font-semibold'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(perm.key)}
                      />
                      <span>{perm.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => saveMutation.mutate()}
                disabled={
                  saveMutation.isPending ||
                  !form.name ||
                  !form.email ||
                  (!editing && form.password.length < 6)
                }
              >
                {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editing ? 'Save Changes' : 'Create Admin'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Admin Password Modal */}
      {pwTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-amber-600" />
              Change Password — {pwTarget.name}
            </h3>
            {pwError && (
              <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">
                {pwError}
              </div>
            )}
            <div>
              <Label>New Password (min 6 characters)</Label>
              <Input
                type="password"
                value={newAdminPassword}
                onChange={(e) => setNewAdminPassword(e.target.value)}
                placeholder="Enter new password"
                className="mt-1"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPwTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={newAdminPassword.length < 6 || resetPwMutation.isPending}
                onClick={() => resetPwMutation.mutate()}
              >
                {resetPwMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Update Password
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Change My Own Password Modal */}
      {myPwOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Lock className="h-5 w-5 text-[#1a3a6b]" />
              Change My Admin Password
            </h3>
            {myPwError && (
              <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">
                {myPwError}
              </div>
            )}
            {myPwSuccess && (
              <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                {myPwSuccess}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <Label>Current Password</Label>
                <Input
                  type="password"
                  value={myPwForm.currentPassword}
                  onChange={(e) => setMyPwForm({ ...myPwForm, currentPassword: e.target.value })}
                />
              </div>
              <div>
                <Label>New Password (min 6 characters)</Label>
                <Input
                  type="password"
                  value={myPwForm.newPassword}
                  onChange={(e) => setMyPwForm({ ...myPwForm, newPassword: e.target.value })}
                />
              </div>
              <div>
                <Label>Confirm New Password</Label>
                <Input
                  type="password"
                  value={myPwForm.confirmPassword}
                  onChange={(e) => setMyPwForm({ ...myPwForm, confirmPassword: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setMyPwOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={
                  !myPwForm.currentPassword ||
                  myPwForm.newPassword.length < 6 ||
                  changeMyPwMutation.isPending
                }
                onClick={() => changeMyPwMutation.mutate()}
              >
                {changeMyPwMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save New Password
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
