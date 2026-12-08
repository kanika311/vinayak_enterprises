'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, CheckSquare, Users, ShoppingBag, Building2, Package,
  MessageSquare, FileText, History, Settings, LogOut, Menu, X, Bell,
  Coffee, Play, Sun, Moon, Clock, CalendarClock, BookOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SITE } from '@/lib/constants';
import { useEmployee } from './employee-context';

function fmtHMS(totalSeconds: number) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const EMPLOYEE_NAV_ITEMS = [
  { key: 'dashboard', href: '/employee/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'tasks', href: '/employee/tasks', label: 'My Tasks', icon: CheckSquare },
  { key: 'leads', href: '/employee/leads', label: 'Website Leads', icon: Users },
  { key: 'inquiries', href: '/employee/inquiries', label: 'Inquiries', icon: MessageSquare },
  { key: 'customers', href: '/employee/customers', label: 'Customers', icon: Building2 },
  { key: 'orders', href: '/employee/orders', label: 'Orders / RFQs', icon: ShoppingBag },
  { key: 'products', href: '/employee/products', label: 'Products', icon: Package },
  { key: 'blogs', href: '/employee/blogs', label: 'Blogs', icon: BookOpen },
  { key: 'catalogues', href: '/employee/catalogues', label: 'Catalogues', icon: FileText },
  { key: 'auditLogs', href: '/employee/audit-logs', label: 'Activity Logs', icon: History },
  { key: 'settings', href: '/employee/settings', label: 'Settings', icon: Settings },
];

export function EmployeeLayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    employee,
    loading,
    isOnBreak,
    activeSeconds,
    alerts,
    dueFollowUps,
    darkMode,
    toggleDarkMode,
    toggleBreak,
    acknowledgeAlert,
    logout,
  } = useEmployee();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    if (bellOpen) document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [bellOpen]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sky-50">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-sky-600 border-t-transparent" />
      </div>
    );
  }

  const permittedNav = EMPLOYEE_NAV_ITEMS.filter((item) =>
    employee?.permissions?.includes(item.key)
  );

  const unreadCount =
    alerts.filter((a) => !a.acknowledgedAt).length + dueFollowUps.length;

  return (
    <div
      className={cn(
        'min-h-screen transition-colors',
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-sky-50/50 text-slate-900'
      )}
    >
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Light-blue/sky themed responsive Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 flex flex-col border-r transition-transform lg:translate-x-0',
          darkMode
            ? 'bg-slate-900 border-slate-800'
            : 'bg-gradient-to-b from-sky-50 via-white to-sky-50/40 border-sky-200',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="h-16 px-4 border-b border-sky-200/80 bg-gradient-to-r from-sky-600 to-[#1a3a6b] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-white rounded-lg p-1 flex items-center justify-center shadow-xs">
              <img src="/logo.png" alt={SITE.name} className="w-full h-full object-contain" />
            </div>
            <div>
              <p className="text-sm font-bold text-white leading-tight">{SITE.name}</p>
              <p className="text-[11px] text-sky-100">Employee CRM</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-white/80 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {permittedNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all',
                  active
                    ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
                    : darkMode
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-sky-100/70 hover:text-sky-900'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div
          className={cn(
            'p-4 border-t space-y-3',
            darkMode ? 'border-slate-800 bg-slate-900' : 'border-sky-200 bg-sky-50/70'
          )}
        >
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{employee?.name}</p>
              <p className="text-xs text-slate-500 truncate">{employee?.email}</p>
            </div>
            <button
              type="button"
              onClick={toggleDarkMode}
              className="p-2 rounded-lg border border-sky-200 hover:bg-sky-100 text-slate-600"
              title="Toggle theme"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
          <Button variant="outline" className="w-full border-sky-200" onClick={logout}>
            <LogOut className="h-4 w-4 mr-2" /> Logout
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Top Header Bar: Live Work Timer, Take Break / End Break, Notification Bell Drawer */}
        <header
          className={cn(
            'sticky top-0 z-30 h-16 border-b px-4 lg:px-6 flex items-center justify-between backdrop-blur-md',
            darkMode
              ? 'bg-slate-900/95 border-slate-800'
              : 'bg-white/95 border-sky-200/80 shadow-2xs'
          )}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-sky-200 text-sky-700"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <span
                className={cn(
                  'h-2.5 w-2.5 rounded-full',
                  isOnBreak ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500 animate-pulse'
                )}
              />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isOnBreak ? 'On Break / Meeting' : 'Active Shift'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Live Work Timer */}
            <div
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-mono font-bold',
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-sky-300'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
              )}
              title="Active work duration today"
            >
              <Clock className="h-3.5 w-3.5 text-sky-600" />
              <span>{fmtHMS(activeSeconds)}</span>
            </div>

            {/* Take Break / End Break Toggle */}
            <Button
              size="sm"
              variant={isOnBreak ? 'default' : 'outline'}
              onClick={() => toggleBreak('Break / Meeting')}
              className={cn(
                isOnBreak
                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                  : 'border-sky-300 text-sky-800 hover:bg-sky-50'
              )}
            >
              {isOnBreak ? (
                <>
                  <Play className="h-3.5 w-3.5 mr-1.5" /> End Break
                </>
              ) : (
                <>
                  <Coffee className="h-3.5 w-3.5 mr-1.5" /> Take Break
                </>
              )}
            </Button>

            {/* Notification Bell Drawer */}
            <div className="relative" ref={bellRef}>
              <button
                type="button"
                onClick={() => setBellOpen(!bellOpen)}
                className="relative p-2 rounded-xl border border-sky-200 hover:bg-sky-50 text-sky-800"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 h-5 min-w-[20px] px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white text-slate-900 border border-sky-200 shadow-2xl z-50 overflow-hidden">
                  <div className="p-3.5 bg-gradient-to-r from-sky-600 to-[#1a3a6b] text-white flex items-center justify-between">
                    <span className="font-bold text-sm">Alerts &amp; Follow-ups</span>
                    <button type="button" onClick={() => setBellOpen(false)}>
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {dueFollowUps.length > 0 && (
                      <div className="p-2 bg-amber-50/60">
                        <p className="text-[11px] font-bold uppercase text-amber-800 px-2 py-1 flex items-center gap-1">
                          <CalendarClock className="h-3.5 w-3.5" /> Due Follow-ups ({dueFollowUps.length})
                        </p>
                        {dueFollowUps.map((f) => (
                          <Link
                            key={f._id}
                            href={`/employee/tasks/${f._id}/edit`}
                            onClick={() => setBellOpen(false)}
                            className="block px-2 py-1.5 hover:bg-amber-100/70 rounded-lg text-xs"
                          >
                            <p className="font-bold text-slate-900">{f.name}</p>
                            <p className="text-slate-600">
                              {f.followUpDate} {f.followUpTime || ''} · {f.concern || f.phone}
                            </p>
                          </Link>
                        ))}
                      </div>
                    )}
                    {alerts.length === 0 && dueFollowUps.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        No alerts or pending follow-ups right now.
                      </div>
                    ) : (
                      alerts.map((a) => (
                        <div key={a._id} className="p-3 hover:bg-sky-50/50 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-xs text-slate-900">{a.title}</p>
                            <span className="text-[10px] text-slate-400">
                              {new Date(a.createdAt).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">{a.message}</p>
                          <div className="flex items-center gap-2 pt-1">
                            {a.link && (
                              <Link
                                href={a.link}
                                onClick={() => setBellOpen(false)}
                                className="text-[11px] font-bold text-sky-700 hover:underline"
                              >
                                Open →
                              </Link>
                            )}
                            {!a.acknowledgedAt && (
                              <button
                                type="button"
                                onClick={() => acknowledgeAlert(a._id)}
                                className="text-[11px] font-semibold text-emerald-700 hover:underline"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
