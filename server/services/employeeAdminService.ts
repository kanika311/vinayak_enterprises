import * as XLSX from 'xlsx';
import mongoose from 'mongoose';
import Employee from '../models/Employee';
import EmployeeSession from '../models/EmployeeSession';
import TaskBatch from '../models/TaskBatch';
import TaskRow from '../models/TaskRow';
import EmployeeAlert from '../models/EmployeeAlert';
import { AppError, escapeRegex, getISTDateString } from '../utils/helpers';
import { DEFAULT_EMPLOYEE_PERMISSIONS, EMPLOYEE_MODULES, TASK_ROW_STATUSES } from '../constants';
import { logAudit } from './auditService';

interface AdminActor {
  id: string;
  name?: string;
  email: string;
}

/** Auto-close stale sessions whose lastPingAt exceeded employee idleTimeoutMinutes */
export const reconcileStaleSessions = async (employeeId?: string) => {
  const query: Record<string, unknown> = { status: 'active' };
  if (employeeId) query.employee = employeeId;

  const activeSessions = await EmployeeSession.find(query)
    .populate('employee', 'idleTimeoutMinutes')
    .lean();

  const now = Date.now();
  const staleIds: string[] = [];
  const staleEmployeeIds: string[] = [];

  for (const s of activeSessions) {
    const emp = s.employee as unknown as { _id: mongoose.Types.ObjectId; idleTimeoutMinutes?: number } | null;
    const timeoutMin = emp?.idleTimeoutMinutes || 30;
    const lastPing = new Date(s.lastPingAt).getTime();
    if (now - lastPing > (timeoutMin + 2) * 60 * 1000) {
      staleIds.push(String(s._id));
      if (emp?._id) staleEmployeeIds.push(String(emp._id));
    }
  }

  if (staleIds.length > 0) {
    await EmployeeSession.updateMany(
      { _id: { $in: staleIds } },
      { $set: { status: 'ended', logoutAt: new Date(), logoutReason: 'idle_timeout' } }
    );
    await Employee.updateMany(
      { _id: { $in: staleEmployeeIds }, currentSessionId: { $in: staleIds } },
      { $set: { presence: 'offline', lastLogoutAt: new Date() }, $unset: { currentSessionId: 1 } }
    );
  }
};

export const listEmployees = async (query: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}) => {
  await reconcileStaleSessions();

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (query.status && ['Active', 'Banned'].includes(query.status)) {
    filter.status = query.status;
  }
  if (query.search) {
    const safe = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ name: safe }, { email: safe }, { phone: safe }];
  }

  const [employees, total] = await Promise.all([
    Employee.find(filter).select('-password').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Employee.countDocuments(filter),
  ]);

  const empIds = employees.map((e) => e._id);
  const todayIST = getISTDateString();

  const [taskStats, todaySessions] = await Promise.all([
    TaskRow.aggregate([
      { $match: { assignedTo: { $in: empIds } } },
      {
        $group: {
          _id: '$assignedTo',
          totalTasks: { $sum: 1 },
          completedTasks: { $sum: { $cond: ['$isCompleted', 1, 0] } },
        },
      },
    ]),
    EmployeeSession.aggregate([
      { $match: { employee: { $in: empIds }, dateIST: todayIST } },
      {
        $group: {
          _id: '$employee',
          activeSecondsToday: { $sum: '$activeSeconds' },
          sessionCountToday: { $sum: 1 },
        },
      },
    ]),
  ]);

  const taskMap = new Map(taskStats.map((t) => [String(t._id), t]));
  const sessionMap = new Map(todaySessions.map((s) => [String(s._id), s]));

  const enriched = employees.map((emp) => {
    const t = taskMap.get(String(emp._id));
    const s = sessionMap.get(String(emp._id));
    return {
      ...emp,
      totalTasks: t?.totalTasks || 0,
      completedTasks: t?.completedTasks || 0,
      activeSecondsToday: s?.activeSecondsToday || 0,
      sessionCountToday: s?.sessionCountToday || 0,
    };
  });

  return {
    employees: enriched,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 1,
  };
};

export const getEmployeeById = async (id: string) => {
  await reconcileStaleSessions(id);
  const employee = await Employee.findById(id).select('-password').lean();
  if (!employee) throw new AppError('Employee not found', 404);
  return employee;
};

export const createEmployee = async (
  data: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    monthlySalary?: number;
    incentiveAmount?: number;
    dailyTarget?: number;
    idleTimeoutMinutes?: number;
    permissions?: string[];
  },
  admin: AdminActor
) => {
  const existing = await Employee.findOne({ email: data.email.toLowerCase().trim() });
  if (existing) throw new AppError('An employee with this email already exists', 400);

  const validPerms = (data.permissions && data.permissions.length > 0
    ? data.permissions
    : DEFAULT_EMPLOYEE_PERMISSIONS
  ).filter((p) => (EMPLOYEE_MODULES as readonly string[]).includes(p));

  const employee = await Employee.create({
    name: data.name,
    email: data.email,
    phone: data.phone,
    password: data.password,
    monthlySalary: Number(data.monthlySalary) || 0,
    incentiveAmount: Number(data.incentiveAmount) || 0,
    dailyTarget: Math.max(1, Number(data.dailyTarget) || 25),
    idleTimeoutMinutes: Math.max(1, Math.min(480, Number(data.idleTimeoutMinutes) || 30)),
    permissions: validPerms,
    createdBy: admin.id,
  });

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'EMPLOYEE_CREATED',
    targetType: 'Employee',
    targetId: String(employee._id),
    details: { name: employee.name, email: employee.email },
  });

  const obj = employee.toObject();
  delete (obj as { password?: string }).password;
  return obj;
};

export const updateEmployee = async (
  id: string,
  data: {
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
    monthlySalary?: number;
    incentiveAmount?: number;
    dailyTarget?: number;
    idleTimeoutMinutes?: number;
    status?: 'Active' | 'Banned';
  },
  admin: AdminActor
) => {
  const employee = await Employee.findById(id).select('+password');
  if (!employee) throw new AppError('Employee not found', 404);

  if (data.email && data.email.toLowerCase().trim() !== employee.email) {
    const dup = await Employee.findOne({ email: data.email.toLowerCase().trim(), _id: { $ne: id } });
    if (dup) throw new AppError('Email already in use by another employee', 400);
    employee.email = data.email.toLowerCase().trim();
  }

  if (data.name !== undefined) employee.name = data.name.trim();
  if (data.phone !== undefined) employee.phone = data.phone.trim();
  if (data.monthlySalary !== undefined) employee.monthlySalary = Math.max(0, Number(data.monthlySalary) || 0);
  if (data.incentiveAmount !== undefined) employee.incentiveAmount = Math.max(0, Number(data.incentiveAmount) || 0);
  if (data.dailyTarget !== undefined) employee.dailyTarget = Math.max(1, Number(data.dailyTarget) || 25);
  if (data.idleTimeoutMinutes !== undefined) {
    employee.idleTimeoutMinutes = Math.max(1, Math.min(480, Number(data.idleTimeoutMinutes) || 30));
  }
  if (data.password && data.password.trim().length >= 6) {
    employee.password = data.password.trim();
  }
  if (data.status && ['Active', 'Banned'].includes(data.status)) {
    employee.status = data.status;
    if (data.status === 'Banned') {
      employee.presence = 'offline';
      employee.lastLogoutAt = new Date();
      employee.currentSessionId = undefined;
      await EmployeeSession.updateMany(
        { employee: id, status: { $in: ['active', 'on_break'] } },
        { $set: { status: 'ended', logoutAt: new Date(), logoutReason: 'admin_revoke' } }
      );
    }
  }

  await employee.save();

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: data.status === 'Banned' ? 'EMPLOYEE_BANNED' : 'EMPLOYEE_UPDATED',
    targetType: 'Employee',
    targetId: String(employee._id),
    details: { name: employee.name, status: employee.status },
  });

  const obj = employee.toObject();
  delete (obj as { password?: string }).password;
  return obj;
};

export const deleteEmployee = async (id: string, admin: AdminActor) => {
  const employee = await Employee.findById(id);
  if (!employee) throw new AppError('Employee not found', 404);

  await Promise.all([
    Employee.findByIdAndDelete(id),
    EmployeeSession.deleteMany({ employee: id }),
    TaskBatch.deleteMany({ assignedTo: id }),
    TaskRow.deleteMany({ assignedTo: id }),
  ]);

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'EMPLOYEE_DELETED',
    targetType: 'Employee',
    targetId: id,
    details: { name: employee.name, email: employee.email },
  });

  return { deleted: true };
};

export const updateEmployeePermissions = async (
  id: string,
  permissions: string[],
  admin: AdminActor
) => {
  const validPerms = permissions.filter((p) => (EMPLOYEE_MODULES as readonly string[]).includes(p));
  const employee = await Employee.findByIdAndUpdate(
    id,
    { $set: { permissions: validPerms } },
    { new: true }
  ).select('-password');

  if (!employee) throw new AppError('Employee not found', 404);

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'PERMISSIONS_UPDATED',
    targetType: 'Employee',
    targetId: id,
    details: { permissions: validPerms },
  });

  return employee;
};

export const getEmployeeSessions = async (
  employeeId: string,
  query: { fromDate?: string; toDate?: string; page?: number; limit?: number }
) => {
  await reconcileStaleSessions(employeeId);

  const employee = await Employee.findById(employeeId).select('-password').lean();
  if (!employee) throw new AppError('Employee not found', 404);

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { employee: employeeId };
  if (query.fromDate || query.toDate) {
    const dateFilter: Record<string, string> = {};
    if (query.fromDate) dateFilter.$gte = query.fromDate;
    if (query.toDate) dateFilter.$lte = query.toDate;
    filter.dateIST = dateFilter;
  }

  const [sessions, total, dailySummary] = await Promise.all([
    EmployeeSession.find(filter).sort({ loginAt: -1 }).skip(skip).limit(limit).lean(),
    EmployeeSession.countDocuments(filter),
    EmployeeSession.aggregate([
      { $match: { employee: new mongoose.Types.ObjectId(employeeId) } },
      {
        $group: {
          _id: '$dateIST',
          sessionCount: { $sum: 1 },
          totalActiveSeconds: { $sum: '$activeSeconds' },
          totalBreakSeconds: { $sum: '$totalBreakSeconds' },
          firstLogin: { $min: '$loginAt' },
          lastLogout: { $max: '$logoutAt' },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 30 },
    ]),
  ]);

  const totalActiveSeconds = sessions.reduce((acc, s) => acc + (s.activeSeconds || 0), 0);
  const totalBreakSeconds = sessions.reduce((acc, s) => acc + (s.totalBreakSeconds || 0), 0);

  return {
    employee,
    sessions,
    dailySummary,
    summary: {
      totalSessions: total,
      totalActiveSeconds,
      totalBreakSeconds,
    },
    page,
    limit,
    pages: Math.ceil(total / limit) || 1,
  };
};

export const forceLogoutEmployee = async (employeeId: string, admin: AdminActor) => {
  const employee = await Employee.findById(employeeId);
  if (!employee) throw new AppError('Employee not found', 404);

  await EmployeeSession.updateMany(
    { employee: employeeId, status: { $in: ['active', 'on_break'] } },
    { $set: { status: 'ended', logoutAt: new Date(), logoutReason: 'admin_revoke' } }
  );

  employee.presence = 'offline';
  employee.lastLogoutAt = new Date();
  employee.currentSessionId = undefined;
  await employee.save();

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'EMPLOYEE_FORCE_LOGOUT',
    targetType: 'Employee',
    targetId: employeeId,
  });

  return { loggedOut: true };
};

export const getEmployeeLeaderboard = async (query: { fromDate?: string; toDate?: string }) => {
  await reconcileStaleSessions();
  const todayIST = getISTDateString();
  const fromDate = query.fromDate || todayIST;
  const toDate = query.toDate || todayIST;

  const employees = await Employee.find({ status: 'Active' })
    .select('name email presence monthlySalary incentiveAmount dailyTarget lastActiveAt')
    .lean();

  const empIds = employees.map((e) => e._id);

  const [sessionAgg, taskAgg] = await Promise.all([
    EmployeeSession.aggregate([
      {
        $match: {
          employee: { $in: empIds },
          dateIST: { $gte: fromDate, $lte: toDate },
        },
      },
      {
        $group: {
          _id: '$employee',
          activeSeconds: { $sum: '$activeSeconds' },
          breakSeconds: { $sum: '$totalBreakSeconds' },
          sessions: { $sum: 1 },
        },
      },
    ]),
    TaskRow.aggregate([
      { $match: { assignedTo: { $in: empIds } } },
      {
        $group: {
          _id: '$assignedTo',
          totalAssigned: { $sum: 1 },
          completedTasks: { $sum: { $cond: ['$isCompleted', 1, 0] } },
          convertedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'Paid / Converted'] }, 1, 0] },
          },
          progressedCount: {
            $sum: { $cond: [{ $ne: ['$status', 'New Lead'] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const sessMap = new Map(sessionAgg.map((s) => [String(s._id), s]));
  const taskMap = new Map(taskAgg.map((t) => [String(t._id), t]));

  const leaderboard = employees
    .map((e) => {
      const s = sessMap.get(String(e._id));
      const t = taskMap.get(String(e._id));
      return {
        ...e,
        activeSeconds: s?.activeSeconds || 0,
        breakSeconds: s?.breakSeconds || 0,
        sessions: s?.sessions || 0,
        totalAssigned: t?.totalAssigned || 0,
        completedTasks: t?.completedTasks || 0,
        convertedCount: t?.convertedCount || 0,
        progressedCount: t?.progressedCount || 0,
      };
    })
    .sort((a, b) => b.completedTasks - a.completedTasks || b.activeSeconds - a.activeSeconds);

  return { leaderboard, fromDate, toDate };
};

export const assignWrittenTask = async (
  data: {
    employeeId: string;
    title: string;
    description?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    dueDate?: string;
    whatsappMessage?: string;
  },
  admin: AdminActor
) => {
  const employee = await Employee.findById(data.employeeId);
  if (!employee) throw new AppError('Employee not found', 404);

  const batch = await TaskBatch.create({
    title: data.title.trim(),
    description: data.description?.trim(),
    type: 'written',
    priority: data.priority || 'medium',
    dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
    whatsappMessage: data.whatsappMessage?.trim() || undefined,
    assignedTo: employee._id,
    assignedBy: admin.id,
    assignedByName: admin.name || admin.email,
    columns: ['Sr No', 'Name', 'Concern', 'Remark', 'Status'],
    rowCount: 1,
    doneCount: 0,
    status: 'pending',
  });

  await TaskRow.create({
    batch: batch._id,
    assignedTo: employee._id,
    srNo: 1,
    name: data.title.trim(),
    concern: data.description?.trim() || 'Written Task',
    status: 'New Lead',
    latestRemark: data.description?.trim() || '',
    remarks: data.description?.trim()
      ? [
          {
            text: data.description.trim(),
            byId: admin.id,
            byName: admin.name || admin.email,
            byRole: 'ADMIN',
            at: new Date(),
          },
        ]
      : [],
  });

  await EmployeeAlert.create({
    title: `New Task Assigned: ${batch.title}`,
    message: data.description?.trim() || `Admin assigned a new ${batch.priority} priority task.`,
    type: 'task_assigned',
    priority: data.priority === 'urgent' || data.priority === 'high' ? 'high' : 'normal',
    requireAck: false,
    playSound: true,
    recipients: [{ employee: employee._id }],
    createdBy: admin.id,
    createdByName: admin.name || admin.email,
    link: `/employee/tasks?batchId=${batch._id}`,
  });

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'WRITTEN_TASK_ASSIGNED',
    targetType: 'TaskBatch',
    targetId: String(batch._id),
    details: { employeeName: employee.name, title: batch.title },
  });

  return batch;
};

const normalizeHeaderKey = (h: string): string =>
  h.toLowerCase().replace(/[^a-z0-9]/g, '');

const pickField = (row: Record<string, unknown>, candidates: string[]): string => {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const found = entries.find(([k]) => normalizeHeaderKey(k) === cand);
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== '') {
      return String(found[1]).trim();
    }
  }
  return '';
};

const normalizeStatus = (raw: string): (typeof TASK_ROW_STATUSES)[number] => {
  const lower = raw.trim().toLowerCase();
  const match = TASK_ROW_STATUSES.find((s) => s.toLowerCase() === lower);
  if (match) return match;
  if (lower.includes('convert') || lower.includes('paid') || lower.includes('won')) return 'Paid / Converted';
  if (lower.includes('follow')) return 'Follow-up Required';
  if (lower.includes('interest')) return 'Interested';
  if (lower.includes('contact')) return 'Contacted';
  if (lower.includes('no resp') || lower.includes('busy')) return 'No Response';
  if (lower.includes('close') || lower.includes('done') || lower.includes('complete')) return 'Closed';
  return 'New Lead';
};

export const assignSheetTask = async (
  data: {
    employeeId: string;
    title: string;
    description?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    dueDate?: string;
    whatsappMessage?: string;
    file: Express.Multer.File;
  },
  admin: AdminActor
) => {
  const employee = await Employee.findById(data.employeeId);
  if (!employee) throw new AppError('Employee not found', 404);

  const workbook = XLSX.read(data.file.buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new AppError('Uploaded spreadsheet has no sheets', 400);

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], {
    defval: '',
  });
  if (!rawRows.length) throw new AppError('Uploaded spreadsheet is empty', 400);

  const columns = Object.keys(rawRows[0] || {});

  const batch = await TaskBatch.create({
    title: data.title.trim() || data.file.originalname.replace(/\.(xlsx|xls|csv)$/i, ''),
    description: data.description?.trim(),
    type: 'sheet',
    priority: data.priority || 'medium',
    dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
    whatsappMessage: data.whatsappMessage?.trim() || undefined,
    assignedTo: employee._id,
    assignedBy: admin.id,
    assignedByName: admin.name || admin.email,
    sourceFileName: data.file.originalname,
    columns,
    rowCount: rawRows.length,
    doneCount: 0,
    status: 'pending',
  });

  let doneCount = 0;
  const rowsToInsert = rawRows.map((raw, idx) => {
    const srRaw = pickField(raw, ['srno', 'sr', 'sno', 'serialno', 'id']);
    const srNo = parseInt(srRaw, 10) || idx + 1;
    const name =
      pickField(raw, [
        'name',
        'fullname',
        'customername',
        'leadname',
        'clientname',
        'contactname',
        'person',
        'company',
        'companyname',
        'institution',
        'school',
        'college',
        'hospital',
      ]) || `Lead #${srNo}`;
    const phone = pickField(raw, [
      'phone',
      'phonenumber',
      'phoneno',
      'mobile',
      'mobileno',
      'mobilenumber',
      'contact',
      'contactno',
      'contactnumber',
      'number',
      'tel',
      'telephone',
    ]);
    const whatsapp =
      pickField(raw, ['whatsapp', 'whatsappno', 'whatsappnumber', 'wa', 'wanumber']) || phone;
    const email = pickField(raw, ['email', 'emailid', 'emailaddress', 'mail', 'mailid']).toLowerCase();
    const city = pickField(raw, ['city', 'town', 'district', 'location', 'address', 'area', 'place']);
    const state = pickField(raw, ['state', 'province', 'region']);
    const pincode = pickField(raw, ['pincode', 'pin', 'zipcode', 'zip', 'postalcode']);
    const gender = pickField(raw, ['gender', 'sex']);
    const concern = pickField(raw, [
      'concern',
      'productinquiry',
      'product',
      'productname',
      'inquiry',
      'enquiry',
      'requirement',
      'category',
      'interest',
      'concernproductinquiry',
      'subject',
      'message',
      'description',
      'model',
    ]);
    const remark = pickField(raw, ['remark', 'remarks', 'note', 'notes', 'comment', 'comments']);
    const rawStatus = pickField(raw, ['status', 'leadstatus', 'stage']);
    const status = normalizeStatus(rawStatus);
    const isCompleted = status === 'Paid / Converted' || status === 'Closed';
    if (isCompleted) doneCount += 1;

    const cleanRaw: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      cleanRaw[k] = v === null || v === undefined ? '' : String(v).trim();
    }

    return {
      batch: batch._id,
      assignedTo: employee._id,
      srNo,
      name,
      phone,
      whatsapp,
      email,
      city,
      state,
      pincode,
      gender,
      concern,
      rawData: cleanRaw,
      status,
      isCompleted,
      latestRemark: remark,
      remarks: remark
        ? [
            {
              text: remark,
              byId: admin.id,
              byName: admin.name || admin.email,
              byRole: 'ADMIN' as const,
              at: new Date(),
            },
          ]
        : [],
      completedAt: isCompleted ? new Date() : undefined,
    };
  });

  await TaskRow.insertMany(rowsToInsert, { ordered: false });

  if (doneCount > 0) {
    batch.doneCount = doneCount;
    await batch.save();
  }

  await EmployeeAlert.create({
    title: `New Lead Sheet Assigned: ${batch.title}`,
    message: `${rowsToInsert.length} leads assigned via ${data.file.originalname}.`,
    type: 'task_assigned',
    priority: data.priority === 'urgent' || data.priority === 'high' ? 'high' : 'normal',
    requireAck: false,
    playSound: true,
    recipients: [{ employee: employee._id }],
    createdBy: admin.id,
    createdByName: admin.name || admin.email,
    link: `/employee/tasks?batchId=${batch._id}`,
  });

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'SHEET_TASK_ASSIGNED',
    targetType: 'TaskBatch',
    targetId: String(batch._id),
    details: {
      employeeName: employee.name,
      fileName: data.file.originalname,
      rowCount: rowsToInsert.length,
    },
  });

  return batch;
};

export const listAdminTaskBatches = async (query: {
  employeeId?: string;
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (query.employeeId) filter.assignedTo = query.employeeId;
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.search) {
    const safe = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ title: safe }, { sourceFileName: safe }];
  }

  const [batches, total] = await Promise.all([
    TaskBatch.find(filter)
      .populate('assignedTo', 'name email presence status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TaskBatch.countDocuments(filter),
  ]);

  return {
    batches,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 1,
  };
};

export const getAdminTaskBatchRows = async (
  batchId: string,
  query: { page?: number; limit?: number; search?: string; status?: string }
) => {
  const batch = await TaskBatch.findById(batchId)
    .populate('assignedTo', 'name email phone')
    .lean();
  if (!batch) throw new AppError('Task batch not found', 404);

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { batch: batchId };
  if (query.status && query.status !== 'all') {
    if (query.status === 'open') filter.isCompleted = false;
    else if (query.status === 'completed') filter.isCompleted = true;
    else filter.status = query.status;
  }
  if (query.search) {
    const safe = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [
      { name: safe },
      { phone: safe },
      { email: safe },
      { city: safe },
      { concern: safe },
      { latestRemark: safe },
    ];
  }

  const [rows, total] = await Promise.all([
    TaskRow.find(filter).sort({ srNo: 1, createdAt: 1 }).skip(skip).limit(limit).lean(),
    TaskRow.countDocuments(filter),
  ]);

  return {
    batch,
    rows,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 1,
  };
};

export const exportBatchSheet = async (batchId: string) => {
  const batch = await TaskBatch.findById(batchId).lean();
  if (!batch) throw new AppError('Task batch not found', 404);

  const rows = await TaskRow.find({ batch: batchId }).sort({ srNo: 1 }).lean();

  const sheetData = rows.map((r) => ({
    'Sr No': r.srNo,
    Name: r.name,
    Phone: r.phone || '',
    WhatsApp: r.whatsapp || '',
    Email: r.email || '',
    City: r.city || '',
    State: r.state || '',
    Pincode: r.pincode || '',
    Gender: r.gender || '',
    'Concern / Product Inquiry': r.concern || '',
    Status: r.status,
    'Latest Remark': r.latestRemark || '',
    'Follow-up Date': r.followUpDate || '',
    'Follow-up Time': r.followUpTime || '',
    Completed: r.isCompleted ? 'Yes' : 'No',
    'Converted To': r.convertedTo?.module || '',
    'All Remarks History': (r.remarks || [])
      .map((rm: { at: Date; byName: string; text: string }) => `[${new Date(rm.at).toLocaleString('en-IN')}] ${rm.byName}: ${rm.text}`)
      .join(' | '),
  }));

  const ws = XLSX.utils.json_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Tasks');
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

  return {
    buffer,
    filename: `${batch.title.replace(/[^a-z0-9-_]/gi, '_')}_export.xlsx`,
  };
};

export const updateTaskBatchWhatsApp = async (
  batchId: string,
  whatsappMessage: string,
  admin: AdminActor
) => {
  const batch = await TaskBatch.findByIdAndUpdate(
    batchId,
    { $set: { whatsappMessage: whatsappMessage.trim() } },
    { new: true }
  );
  if (!batch) throw new AppError('Task batch not found', 404);

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'TASK_BATCH_WHATSAPP_UPDATED',
    targetType: 'TaskBatch',
    targetId: batchId,
  });

  return batch;
};

export const reopenTaskBatch = async (batchId: string, admin: AdminActor) => {
  const batch = await TaskBatch.findByIdAndUpdate(
    batchId,
    { $set: { status: 'reopened', reopenedAt: new Date() }, $unset: { submittedAt: 1 } },
    { new: true }
  );
  if (!batch) throw new AppError('Task batch not found', 404);

  await EmployeeAlert.create({
    title: `Task Batch Reopened: ${batch.title}`,
    message: 'Admin reopened this task batch so you can continue updating pending rows.',
    type: 'task_assigned',
    priority: 'normal',
    requireAck: false,
    playSound: true,
    recipients: [{ employee: batch.assignedTo }],
    createdBy: admin.id,
    createdByName: admin.name || admin.email,
    link: `/employee/tasks?batchId=${batch._id}`,
  });

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'TASK_BATCH_REOPENED',
    targetType: 'TaskBatch',
    targetId: batchId,
  });

  return batch;
};

export const deleteTaskBatch = async (batchId: string, admin: AdminActor) => {
  const batch = await TaskBatch.findById(batchId);
  if (!batch) throw new AppError('Task batch not found', 404);

  await Promise.all([
    TaskRow.deleteMany({ batch: batchId }),
    TaskBatch.findByIdAndDelete(batchId),
  ]);

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'TASK_BATCH_DELETED',
    targetType: 'TaskBatch',
    targetId: batchId,
    details: { title: batch.title, rowCount: batch.rowCount },
  });

  return { deleted: true };
};

export const sendAdminAlert = async (
  data: {
    title: string;
    message: string;
    priority?: 'normal' | 'high' | 'urgent';
    requireAck?: boolean;
    playSound?: boolean;
    targetAll?: boolean;
    employeeIds?: string[];
  },
  admin: AdminActor
) => {
  let targetIds: mongoose.Types.ObjectId[] = [];
  if (data.targetAll) {
    const activeEmps = await Employee.find({ status: 'Active' }).select('_id').lean();
    targetIds = activeEmps.map((e) => e._id as mongoose.Types.ObjectId);
  } else if (data.employeeIds?.length) {
    const emps = await Employee.find({ _id: { $in: data.employeeIds }, status: 'Active' })
      .select('_id')
      .lean();
    targetIds = emps.map((e) => e._id as mongoose.Types.ObjectId);
  }

  if (!targetIds.length) {
    throw new AppError('No active target employees selected', 400);
  }

  const alert = await EmployeeAlert.create({
    title: data.title.trim(),
    message: data.message.trim(),
    type: data.targetAll ? 'broadcast' : 'direct',
    priority: data.priority || 'normal',
    requireAck: data.requireAck !== false,
    playSound: data.playSound !== false,
    targetAll: Boolean(data.targetAll),
    recipients: targetIds.map((id) => ({ employee: id })),
    createdBy: admin.id,
    createdByName: admin.name || admin.email,
  });

  await logAudit({
    actorId: admin.id,
    actorName: admin.name || admin.email,
    actorRole: 'ADMIN',
    action: 'ADMIN_ALERT_SENT',
    targetType: 'EmployeeAlert',
    targetId: String(alert._id),
    details: { targetAll: Boolean(data.targetAll), recipientCount: targetIds.length, title: alert.title },
  });

  return alert;
};

export const listAdminAlerts = async (query: { page?: number; limit?: number }) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const [alerts, total] = await Promise.all([
    EmployeeAlert.find({ type: { $in: ['broadcast', 'direct'] } })
      .populate('recipients.employee', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    EmployeeAlert.countDocuments({ type: { $in: ['broadcast', 'direct'] } }),
  ]);

  return { alerts, total, page, limit, pages: Math.ceil(total / limit) || 1 };
};
