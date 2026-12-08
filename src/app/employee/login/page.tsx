'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Mail, Loader2, AlertCircle, ShieldCheck } from 'lucide-react';
import { empPost } from '@/lib/employee-api';
import { SITE } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { EmployeeUser } from '@/types/employee';

function EmployeeLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams?.get('reason');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await empPost<{
        token: string;
        sessionId: string;
        employee: EmployeeUser;
      }>('/employee/auth/login', { email, password });

      if (res.employee.role !== 'EMPLOYEE') {
        setError('Access denied: Employee credentials required.');
        setLoading(false);
        return;
      }

      localStorage.setItem('employee_token', res.token);
      localStorage.setItem('employee_session_id', res.sessionId);
      localStorage.setItem('employee_user', JSON.stringify(res.employee));

      const perms = res.employee.permissions || [];
      if (perms.includes('dashboard')) {
        router.replace('/employee/dashboard');
      } else if (perms.includes('tasks')) {
        router.replace('/employee/tasks');
      } else {
        router.replace('/employee/dashboard');
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Invalid email or password';
      setError(msg);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100 via-white to-blue-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-sky-200 shadow-xl p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 mx-auto bg-sky-50 border border-sky-200 rounded-2xl p-2 flex items-center justify-center shadow-xs">
            <img src="/logo.png" alt={SITE.name} className="w-full h-full object-contain" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#1a3a6b]">{SITE.name}</h1>
          <p className="text-sm font-medium text-sky-700 flex items-center justify-center gap-1.5">
            <ShieldCheck className="h-4 w-4" /> Employee CRM Portal
          </p>
        </div>

        {reason === 'idle_timeout' && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            You were automatically logged out due to inactivity. Please login again to resume your shift.
          </div>
        )}

        {reason === 'admin_revoke' && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Your session was ended by an Administrator.
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="emp-email">Work Email</Label>
            <div className="relative mt-1">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                id="emp-email"
                type="email"
                required
                placeholder="employee@vinayakenterprisess.agency"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="emp-password">Password</Label>
            <div className="relative mt-1">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                id="emp-password"
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl"
          >
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Start Shift &amp; Sign In
          </Button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Vinayak Enterprises · Ambala Cantt · Authorized Team Access Only
        </p>
      </div>
    </div>
  );
}

export default function EmployeeLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-sky-50" />}>
      <EmployeeLoginForm />
    </Suspense>
  );
}
