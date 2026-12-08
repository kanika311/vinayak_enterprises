'use client';

import { usePathname } from 'next/navigation';
import { EmployeeProvider } from '@/components/employee/employee-context';
import { EmployeeLayoutShell } from '@/components/employee/employee-layout';

export default function EmployeeRootLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === '/employee/login';

  return (
    <EmployeeProvider>
      {isLogin ? children : <EmployeeLayoutShell>{children}</EmployeeLayoutShell>}
    </EmployeeProvider>
  );
}
