export const EMPLOYEE_MODULE_LIST = [
  { key: 'dashboard', label: 'Dashboard', description: 'Analytics, shift timer & bonus tracker' },
  { key: 'tasks', label: 'My Tasks CRM', description: 'Assigned task sheets, leads & follow-ups' },
  { key: 'leads', label: 'Website Leads', description: 'Contact form & website inquiries' },
  { key: 'orders', label: 'Orders / RFQs', description: 'Quotation requests & order pipeline' },
  { key: 'customers', label: 'Customers', description: 'Institutions, dealers & buyers directory' },
  { key: 'products', label: 'Products: View', description: 'View product catalog & specifications' },
  { key: 'productsCreate', label: 'Products: Create', description: 'Add new products to catalog' },
  { key: 'productsEdit', label: 'Products: Edit', description: 'Edit existing product details & pricing' },
  { key: 'productsDelete', label: 'Products: Delete', description: 'Delete products from catalog' },
  { key: 'blogs', label: 'Blogs: View', description: 'View blog posts & articles' },
  { key: 'blogsCreate', label: 'Blogs: Create', description: 'Create new blog posts' },
  { key: 'blogsEdit', label: 'Blogs: Edit', description: 'Edit existing blog posts' },
  { key: 'blogsDelete', label: 'Blogs: Delete', description: 'Delete blog posts' },
  { key: 'inquiries', label: 'Inquiries', description: 'Product & bulk inquiry queue' },
  { key: 'rfqs', label: 'RFQs', description: 'Bulk quote requests' },
  { key: 'catalogues', label: 'Catalogues', description: 'PDF product catalogues' },
  { key: 'payments', label: 'Payments', description: 'Payment & invoice tracking' },
  { key: 'shareTasks', label: 'Share / Transfer Tasks', description: 'Transfer leads to co-employees' },
  { key: 'auditLogs', label: 'Activity & Audit Logs', description: 'Personal activity trail' },
  { key: 'settings', label: 'Preferences', description: 'WhatsApp template & UI settings' },
] as const;

export const TASK_STATUS_OPTIONS = [
  'New Lead',
  'Contacted',
  'Interested',
  'Follow-up Required',
  'No Response',
  'Paid / Converted',
  'Closed',
] as const;

export type TaskStatusOption = (typeof TASK_STATUS_OPTIONS)[number];

export interface EmployeeUser {
  _id?: string;
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'EMPLOYEE';
  status?: 'Active' | 'Banned';
  monthlySalary: number;
  incentiveAmount: number;
  dailyTarget: number;
  idleTimeoutMinutes: number;
  permissions: string[];
  presence: 'online' | 'on_break' | 'offline';
  lastLoginAt?: string;
  lastLogoutAt?: string;
  lastActiveAt?: string;
  totalTasks?: number;
  completedTasks?: number;
  activeSecondsToday?: number;
  sessionCountToday?: number;
}

export interface EmployeeBreakRecord {
  startedAt: string;
  endedAt?: string;
  reason?: string;
  durationSeconds?: number;
}

export interface EmployeeSessionRecord {
  _id: string;
  employee: string;
  dateIST: string;
  loginAt: string;
  logoutAt?: string;
  logoutReason?: 'manual' | 'idle_timeout' | 'admin_revoke' | 'system';
  lastPingAt: string;
  status: 'active' | 'on_break' | 'ended';
  breaks: EmployeeBreakRecord[];
  totalBreakSeconds: number;
  activeSeconds: number;
}

export interface TaskRemarkItem {
  text: string;
  byId: string;
  byName: string;
  byRole: 'ADMIN' | 'EMPLOYEE' | 'SYSTEM';
  at: string;
}

export interface TaskBatchRecord {
  _id: string;
  title: string;
  description?: string;
  type: 'written' | 'sheet';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate?: string;
  assignedTo: { _id: string; name: string; email: string; presence?: string } | string;
  assignedByName: string;
  sourceFileName?: string;
  whatsappMessage?: string;
  columns: string[];
  rowCount: number;
  doneCount: number;
  status: 'pending' | 'in_progress' | 'submitted' | 'reopened';
  submittedAt?: string;
  reopenedAt?: string;
  createdAt: string;
}

export interface TaskRowRecord {
  _id: string;
  batch: string | TaskBatchRecord;
  assignedTo: string;
  srNo: number;
  name: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  city?: string;
  state?: string;
  pincode?: string;
  gender?: string;
  concern?: string;
  rawData?: Record<string, string>;
  status: TaskStatusOption;
  isCompleted: boolean;
  latestRemark: string;
  remarks: TaskRemarkItem[];
  followUpDate?: string;
  followUpTime?: string;
  convertedTo?: {
    module: string;
    recordId: string;
    convertedAt: string;
    convertedByName: string;
  };
  transferredFrom?: {
    employeeId: string;
    employeeName: string;
    batchId: string;
    at: string;
    note?: string;
  };
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeAlertRecord {
  _id: string;
  title: string;
  message: string;
  type: 'broadcast' | 'direct' | 'task_assigned' | 'task_transfer' | 'followup_reminder';
  priority: 'normal' | 'high' | 'urgent';
  requireAck: boolean;
  playSound: boolean;
  createdByName: string;
  link?: string;
  readAt?: string;
  acknowledgedAt?: string;
  createdAt: string;
}

export interface EmployeeDashboardData {
  account: {
    id: string;
    name: string;
    email: string;
    presence: 'online' | 'on_break' | 'offline';
    lastLoginAt?: string;
    lastLogoutAt?: string;
    activeSecondsToday: number;
    breakSecondsToday: number;
    todaySessions: EmployeeSessionRecord[];
  };
  payroll: {
    monthlySalary: number;
    incentiveAmount: number;
    dailyTarget: number;
    completedTodayCount: number;
  };
  summary: {
    totalAssigned: number;
    completedTasks: number;
    openTasks: number;
    convertedLeads: number;
    pendingFollowUps: number;
    activeLeads: number;
  };
  charts: {
    statusBreakdown: { status: string; count: number }[];
    cityBreakdown: { city: string; count: number }[];
    concernBreakdown: { concern: string; count: number }[];
    dailyProgress: { date: string; count: number }[];
  };
  dueFollowUps: TaskRowRecord[];
}
