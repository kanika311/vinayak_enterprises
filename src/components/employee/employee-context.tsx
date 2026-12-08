'use client';

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { BellRing, CalendarClock, ShieldAlert, Volume2, X, CheckCircle2, ArrowRight } from 'lucide-react';
import { empGet, empPost } from '@/lib/employee-api';
import { Button } from '@/components/ui/button';
import type { EmployeeAlertRecord, EmployeeUser, TaskRowRecord } from '@/types/employee';

interface EmployeeContextValue {
  employee: EmployeeUser | null;
  loading: boolean;
  isOnBreak: boolean;
  activeSeconds: number;
  breakSeconds: number;
  alerts: EmployeeAlertRecord[];
  dueFollowUps: TaskRowRecord[];
  darkMode: boolean;
  toggleDarkMode: () => void;
  toggleBreak: (reason?: string) => Promise<void>;
  acknowledgeAlert: (alertId: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAlerts: () => Promise<void>;
}

const EmployeeContext = createContext<EmployeeContextValue | null>(null);

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.15, now + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.3);
    });
  } catch {
    // ignore audio block
  }
}

export function EmployeeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [employee, setEmployee] = useState<EmployeeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOnBreak, setIsOnBreak] = useState(false);
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [breakSeconds, setBreakSeconds] = useState(0);
  const [alerts, setAlerts] = useState<EmployeeAlertRecord[]>([]);
  const [dueFollowUps, setDueFollowUps] = useState<TaskRowRecord[]>([]);
  const [followUpModalOpen, setFollowUpModalOpen] = useState(false);
  const [urgentAlert, setUrgentAlert] = useState<EmployeeAlertRecord | null>(null);
  const [darkMode, setDarkMode] = useState(false);

  const lastInteractionRef = useRef<number>(Date.now());
  const playedAlertIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const savedTheme = localStorage.getItem('ve_emp_theme');
    if (savedTheme === 'dark') setDarkMode(true);
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem('ve_emp_theme', next ? 'dark' : 'light');
      return next;
    });
  };

  const refreshAlerts = useCallback(async () => {
    try {
      const data = await empGet<{ alerts: EmployeeAlertRecord[]; dueFollowUps: TaskRowRecord[] }>(
        '/employee/alerts'
      );
      setAlerts(data.alerts || []);
      setDueFollowUps(data.dueFollowUps || []);

      // Check for unacknowledged urgent/ack-required admin alerts
      const pendingAck = (data.alerts || []).find(
        (a) => a.requireAck && !a.acknowledgedAt
      );
      if (pendingAck) {
        setUrgentAlert(pendingAck);
        if (pendingAck.playSound && !playedAlertIdsRef.current.has(pendingAck._id)) {
          playedAlertIdsRef.current.add(pendingAck._id);
          playAlertChime();
        }
      }

      // Show overdue/due follow-up modal ONCE per login session
      const sessionKey = `ve_followup_shown_${localStorage.getItem('employee_session_id') || 'default'}`;
      if (
        (data.dueFollowUps || []).length > 0 &&
        !sessionStorage.getItem(sessionKey)
      ) {
        sessionStorage.setItem(sessionKey, '1');
        setFollowUpModalOpen(true);
      }
    } catch {
      // ignore polling error
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await empPost('/employee/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('employee_token');
    localStorage.removeItem('employee_user');
    localStorage.removeItem('employee_session_id');
    router.replace('/employee/login');
  }, [router]);

  // Initial load
  useEffect(() => {
    if (pathname === '/employee/login') {
      setLoading(false);
      return;
    }
    const init = async () => {
      const token = localStorage.getItem('employee_token');
      if (!token) {
        router.replace('/employee/login');
        return;
      }
      try {
        const me = await empGet<EmployeeUser>('/employee/auth/me');
        setEmployee(me);
        setIsOnBreak(me.presence === 'on_break');
        setLoading(false);
        await refreshAlerts();
      } catch {
        localStorage.removeItem('employee_token');
        router.replace('/employee/login');
      }
    };
    init();
  }, [pathname, router, refreshAlerts]);

  // Activity listener for idle auto-logout
  useEffect(() => {
    const updateActivity = () => {
      lastInteractionRef.current = Date.now();
    };
    window.addEventListener('mousemove', updateActivity);
    window.addEventListener('keydown', updateActivity);
    window.addEventListener('click', updateActivity);
    window.addEventListener('scroll', updateActivity);
    return () => {
      window.removeEventListener('mousemove', updateActivity);
      window.removeEventListener('keydown', updateActivity);
      window.removeEventListener('click', updateActivity);
      window.removeEventListener('scroll', updateActivity);
    };
  }, []);

  // Live 1-second local timer tick
  useEffect(() => {
    if (!employee) return;
    const id = setInterval(() => {
      if (isOnBreak) {
        setBreakSeconds((s) => s + 1);
      } else {
        setActiveSeconds((s) => s + 1);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [employee, isOnBreak]);

  // EmployeeSessionPing heartbeat every 30s
  useEffect(() => {
    if (!employee || pathname === '/employee/login') return;
    const pingServer = async () => {
      const idleMs = Date.now() - lastInteractionRef.current;
      const timeoutMs = (employee.idleTimeoutMinutes || 30) * 60 * 1000;
      const isIdle = !isOnBreak && idleMs > timeoutMs;

      try {
        const res = await empPost<{
          loggedOut: boolean;
          reason?: string;
          sessionStatus?: 'active' | 'on_break' | 'ended';
          activeSeconds?: number;
          totalBreakSeconds?: number;
          unreadAlertsCount?: number;
        }>('/employee/session/ping', { isIdle });

        if (res.loggedOut) {
          localStorage.removeItem('employee_token');
          localStorage.removeItem('employee_session_id');
          router.replace(`/employee/login?reason=${res.reason || 'idle_timeout'}`);
          return;
        }
        if (typeof res.activeSeconds === 'number') setActiveSeconds(res.activeSeconds);
        if (typeof res.totalBreakSeconds === 'number') setBreakSeconds(res.totalBreakSeconds);
        setIsOnBreak(res.sessionStatus === 'on_break');
        await refreshAlerts();
      } catch {
        // handled by interceptor if 401
      }
    };

    pingServer();
    const interval = setInterval(pingServer, 30_000);
    return () => clearInterval(interval);
  }, [employee, isOnBreak, pathname, router, refreshAlerts]);

  const toggleBreak = async (reason?: string) => {
    const action = isOnBreak ? 'end' : 'start';
    const res = await empPost<{
      sessionStatus: 'active' | 'on_break';
      totalBreakSeconds: number;
      activeSeconds: number;
    }>('/employee/session/break', { action, reason: reason || 'Break / Meeting' });
    setIsOnBreak(res.sessionStatus === 'on_break');
    setActiveSeconds(res.activeSeconds);
    setBreakSeconds(res.totalBreakSeconds);
  };

  const acknowledgeAlert = async (alertId: string) => {
    await empPost(`/employee/alerts/${alertId}/ack`);
    setAlerts((prev) =>
      prev.map((a) => (a._id === alertId ? { ...a, acknowledgedAt: new Date().toISOString() } : a))
    );
    if (urgentAlert?._id === alertId) setUrgentAlert(null);
  };

  return (
    <EmployeeContext.Provider
      value={{
        employee,
        loading,
        isOnBreak,
        activeSeconds,
        breakSeconds,
        alerts,
        dueFollowUps,
        darkMode,
        toggleDarkMode,
        toggleBreak,
        acknowledgeAlert,
        logout,
        refreshAlerts,
      }}
    >
      {children}

      {/* EmployeeAlertListener: Urgent Admin Alert Modal */}
      {urgentAlert && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border-2 border-orange-500 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2 text-orange-600">
                <BellRing className="h-6 w-6 animate-bounce" />
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  {urgentAlert.priority} Admin Alert
                </span>
              </div>
              <Volume2 className="h-4 w-4 text-slate-400" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">{urgentAlert.title}</h3>
            <p className="text-sm text-slate-700 leading-relaxed">{urgentAlert.message}</p>
            <p className="text-xs text-slate-400">From: {urgentAlert.createdByName}</p>
            <div className="flex justify-end gap-2 pt-2">
              {urgentAlert.link && (
                <Link href={urgentAlert.link} onClick={() => acknowledgeAlert(urgentAlert._id)}>
                  <Button variant="outline" size="sm">
                    Open Link <ArrowRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </Link>
              )}
              <Button onClick={() => acknowledgeAlert(urgentAlert._id)}>
                <CheckCircle2 className="h-4 w-4 mr-1.5" /> Acknowledge
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* EmployeeAlertListener: Due / Overdue Follow-ups Modal (Shown ONCE per session) */}
      {followUpModalOpen && dueFollowUps.length > 0 && (
        <div className="fixed inset-0 z-[65] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-sky-700">
                <CalendarClock className="h-5 w-5" />
                <h3 className="font-bold text-base">
                  Due &amp; Overdue Follow-ups ({dueFollowUps.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFollowUpModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Click any follow-up below to open its Edit page and update status/remarks immediately. (This popup shows once per login session and remains in the Bell drawer.)
            </p>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {dueFollowUps.map((f) => (
                <Link
                  key={f._id}
                  href={`/employee/tasks/${f._id}/edit`}
                  onClick={() => setFollowUpModalOpen(false)}
                  className="py-2.5 px-2 hover:bg-sky-50 rounded-lg flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 truncate">{f.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {f.concern || f.phone || 'Follow-up scheduled'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      {f.followUpDate} {f.followUpTime || ''}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <Button onClick={() => setFollowUpModalOpen(false)}>Got it</Button>
            </div>
          </div>
        </div>
      )}
    </EmployeeContext.Provider>
  );
}

export function useEmployee() {
  const ctx = useContext(EmployeeContext);
  if (!ctx) throw new Error('useEmployee must be used within EmployeeProvider');
  return ctx;
}

export function EmployeePermissionGuard({
  module,
  children,
}: {
  module: string;
  children: React.ReactNode;
}) {
  const { employee, loading } = useEmployee();
  const router = useRouter();

  const allowed = Boolean(employee?.permissions?.includes(module));

  useEffect(() => {
    if (!loading && employee && !allowed) {
      const fallback = employee.permissions?.[0];
      if (fallback && fallback !== module) {
        const routeMap: Record<string, string> = {
          dashboard: '/employee/dashboard',
          tasks: '/employee/tasks',
          leads: '/employee/leads',
          customers: '/employee/customers',
          inquiries: '/employee/inquiries',
          products: '/employee/products',
          orders: '/employee/orders',
        };
        if (routeMap[fallback]) {
          router.replace(routeMap[fallback]);
        }
      }
    }
  }, [loading, employee, allowed, module, router]);

  if (loading) return null;
  if (!allowed) {
    return (
      <div className="max-w-md mx-auto mt-16 bg-white rounded-2xl border border-red-200 p-8 text-center shadow-sm">
        <ShieldAlert className="h-12 w-12 text-red-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">403 — Access Restricted</h2>
        <p className="text-sm text-slate-600 mt-1">
          You do not have permission to access the <strong>{module}</strong> module. Contact your Vinayak Enterprises Admin if needed.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
