import jwt, { type SignOptions } from 'jsonwebtoken';
import mongoose from 'mongoose';
import Employee from '../models/Employee';
import EmployeeSession from '../models/EmployeeSession';
import TaskBatch from '../models/TaskBatch';
import TaskRow from '../models/TaskRow';
import EmployeeAlert from '../models/EmployeeAlert';
import Customer from '../models/Customer';
import Inquiry from '../models/Inquiry';
import Lead from '../models/Lead';
import Product from '../models/Product';
import RFQ from '../models/RFQ';
import Catalogue from '../models/Catalogue';
import Category from '../models/Category';
import Blog from '../models/Blog';
import { AppError, escapeRegex, generateSlug, getISTDateString, sanitizeExternalUrl } from '../utils/helpers';
import { TASK_ROW_STATUSES } from '../constants';
import { logAudit } from './auditService';
import { isEmailConfigured, sendEmail } from '../config/email';

export const loginEmployee = async (
  email: string,
  password: string,
  meta: { ipAddress?: string; userAgent?: string }
) => {
  const employee = await Employee.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!employee || !(await employee.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401);
  }
  if (employee.status === 'Banned') {
    throw new AppError('Your account is suspended/banned. Contact Admin.', 403);
  }

  // Close any lingering open sessions cleanly
  await EmployeeSession.updateMany(
    { employee: employee._id, status: { $in: ['active', 'on_break'] } },
    { $set: { status: 'ended', logoutAt: new Date(), logoutReason: 'system' } }
  );

  const now = new Date();
  const session = await EmployeeSession.create({
    employee: employee._id,
    dateIST: getISTDateString(now),
    loginAt: now,
    lastPingAt: now,
    status: 'active',
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  employee.presence = 'online';
  employee.lastLoginAt = now;
  employee.lastActiveAt = now;
  employee.currentSessionId = session._id;
  await employee.save();

  const expiresIn = (process.env.JWT_EXPIRES_IN || '1d') as SignOptions['expiresIn'];
  const token = jwt.sign(
    {
      id: employee._id.toString(),
      email: employee.email,
      role: 'EMPLOYEE',
      sessionId: session._id.toString(),
    },
    process.env.JWT_SECRET!,
    { expiresIn }
  );

  await logAudit({
    actorId: employee._id.toString(),
    actorName: employee.name,
    actorRole: 'EMPLOYEE',
    action: 'EMPLOYEE_LOGIN',
    targetType: 'EmployeeSession',
    targetId: session._id.toString(),
    ipAddress: meta.ipAddress,
  });

  return {
    token,
    sessionId: session._id.toString(),
    employee: {
      id: employee._id.toString(),
      name: employee.name,
      email: employee.email,
      phone: employee.phone,
      role: 'EMPLOYEE' as const,
      permissions: employee.permissions || [],
      idleTimeoutMinutes: employee.idleTimeoutMinutes || 30,
      monthlySalary: employee.monthlySalary,
      incentiveAmount: employee.incentiveAmount,
      dailyTarget: employee.dailyTarget,
      presence: employee.presence,
      avatar: employee.avatar,
    },
  };
};

export const logoutEmployee = async (
  employeeId: string,
  sessionId?: string,
  reason: 'manual' | 'idle_timeout' | 'admin_revoke' | 'system' = 'manual'
) => {
  const now = new Date();
  if (sessionId) {
    const session = await EmployeeSession.findById(sessionId);
    if (session && session.status !== 'ended') {
      // Close any open break
      const lastBreak = session.breaks[session.breaks.length - 1];
      if (lastBreak && !lastBreak.endedAt) {
        lastBreak.endedAt = now;
        lastBreak.durationSeconds = Math.max(
          0,
          Math.floor((now.getTime() - new Date(lastBreak.startedAt).getTime()) / 1000)
        );
        session.totalBreakSeconds = (session.totalBreakSeconds || 0) + lastBreak.durationSeconds;
      }
      session.status = 'ended';
      session.logoutAt = now;
      session.logoutReason = reason;
      await session.save();
    }
  }

  const emp = await Employee.findByIdAndUpdate(
    employeeId,
    { $set: { presence: 'offline', lastLogoutAt: now }, $unset: { currentSessionId: 1 } },
    { new: true }
  );

  if (emp) {
    await logAudit({
      actorId: employeeId,
      actorName: emp.name,
      actorRole: reason === 'idle_timeout' ? 'SYSTEM' : 'EMPLOYEE',
      action: reason === 'idle_timeout' ? 'SESSION_IDLE_LOGOUT' : 'EMPLOYEE_LOGOUT',
      targetType: 'EmployeeSession',
      targetId: sessionId,
    });
  }

  return { loggedOut: true, reason };
};

export const pingSession = async (
  employeeId: string,
  sessionId?: string,
  body?: { isIdle?: boolean }
) => {
  const employee = await Employee.findById(employeeId).select('-password');
  if (!employee) throw new AppError('Employee not found', 404);
  if (employee.status === 'Banned') throw new AppError('Account suspended', 403);

  const now = new Date();
  const session = sessionId
    ? await EmployeeSession.findById(sessionId)
    : await EmployeeSession.findOne({ employee: employeeId, status: { $in: ['active', 'on_break'] } }).sort({
        loginAt: -1,
      });

  if (!session || session.status === 'ended') {
    return { loggedOut: true, reason: session?.logoutReason || 'ended' };
  }

  if (body?.isIdle && session.status !== 'on_break') {
    await logoutEmployee(employeeId, session._id.toString(), 'idle_timeout');
    return { loggedOut: true, reason: 'idle_timeout' };
  }

  const elapsedSec = Math.max(
    0,
    Math.min(120, Math.floor((now.getTime() - new Date(session.lastPingAt).getTime()) / 1000))
  );

  if (session.status === 'active') {
    session.activeSeconds = (session.activeSeconds || 0) + elapsedSec;
  }
  session.lastPingAt = now;
  await session.save();

  employee.lastActiveAt = now;
  employee.presence = session.status === 'on_break' ? 'on_break' : 'online';
  await employee.save();

  const unreadAlertsCount = await EmployeeAlert.countDocuments({
    recipients: {
      $elemMatch: {
        employee: employee._id,
        acknowledgedAt: { $exists: false },
      },
    },
  });

  return {
    loggedOut: false,
    sessionStatus: session.status,
    activeSeconds: session.activeSeconds,
    totalBreakSeconds: session.totalBreakSeconds,
    idleTimeoutMinutes: employee.idleTimeoutMinutes || 30,
    unreadAlertsCount,
  };
};

export const toggleBreak = async (
  employeeId: string,
  sessionId: string | undefined,
  action: 'start' | 'end',
  reason?: string
) => {
  const session = sessionId
    ? await EmployeeSession.findById(sessionId)
    : await EmployeeSession.findOne({ employee: employeeId, status: { $in: ['active', 'on_break'] } }).sort({
        loginAt: -1,
      });

  if (!session || session.status === 'ended') {
    throw new AppError('No active session found', 400);
  }

  const now = new Date();
  if (action === 'start') {
    if (session.status !== 'on_break') {
      session.breaks.push({ startedAt: now, reason: reason || 'Break / Meeting' });
      session.status = 'on_break';
      session.lastPingAt = now;
      await session.save();
      await Employee.findByIdAndUpdate(employeeId, { $set: { presence: 'on_break', lastActiveAt: now } });
    }
  } else {
    const lastBreak = session.breaks[session.breaks.length - 1];
    if (lastBreak && !lastBreak.endedAt) {
      lastBreak.endedAt = now;
      lastBreak.durationSeconds = Math.max(
        0,
        Math.floor((now.getTime() - new Date(lastBreak.startedAt).getTime()) / 1000)
      );
      session.totalBreakSeconds = (session.totalBreakSeconds || 0) + lastBreak.durationSeconds;
    }
    session.status = 'active';
    session.lastPingAt = now;
    await session.save();
    await Employee.findByIdAndUpdate(employeeId, { $set: { presence: 'online', lastActiveAt: now } });
  }

  return {
    sessionStatus: session.status,
    totalBreakSeconds: session.totalBreakSeconds,
    activeSeconds: session.activeSeconds,
    breaks: session.breaks,
  };
};

export const getEmployeeDashboard = async (employeeId: string) => {
  const employee = await Employee.findById(employeeId).select('-password').lean();
  if (!employee) throw new AppError('Employee not found', 404);

  const todayIST = getISTDateString();
  const empObjId = new mongoose.Types.ObjectId(employeeId);

  const startOfTodayIST = new Date(`${todayIST}T00:00:00.000+05:30`);
  const sevenDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);

  const [todaySessions, taskAgg, statusAgg, cityAgg, concernAgg, completedTodayCount, dailyAgg, dueFollowUps] =
    await Promise.all([
      EmployeeSession.find({ employee: empObjId, dateIST: todayIST }).sort({ loginAt: -1 }).lean(),
      TaskRow.aggregate([
        { $match: { assignedTo: empObjId } },
        {
          $group: {
            _id: null,
            totalAssigned: { $sum: 1 },
            completedTasks: { $sum: { $cond: ['$isCompleted', 1, 0] } },
            openTasks: { $sum: { $cond: ['$isCompleted', 0, 1] } },
            convertedLeads: { $sum: { $cond: [{ $eq: ['$status', 'Paid / Converted'] }, 1, 0] } },
            pendingFollowUps: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ['$isCompleted', false] }, { $ne: ['$followUpDate', null] }, { $ne: ['$followUpDate', ''] }] },
                  1,
                  0,
                ],
              },
            },
            activeLeads: {
              $sum: {
                $cond: [
                  { $in: ['$status', ['Contacted', 'Interested', 'Follow-up Required']] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      TaskRow.aggregate([
        { $match: { assignedTo: empObjId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      TaskRow.aggregate([
        { $match: { assignedTo: empObjId, city: { $exists: true, $ne: '' } } },
        { $group: { _id: '$city', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      TaskRow.aggregate([
        { $match: { assignedTo: empObjId, concern: { $exists: true, $ne: '' } } },
        { $group: { _id: '$concern', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      TaskRow.countDocuments({
        assignedTo: empObjId,
        isCompleted: true,
        completedAt: { $gte: startOfTodayIST },
      }),
      TaskRow.aggregate([
        { $match: { assignedTo: empObjId, isCompleted: true, completedAt: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt', timezone: 'Asia/Kolkata' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      TaskRow.find({
        assignedTo: empObjId,
        isCompleted: false,
        followUpDate: { $lte: todayIST, $ne: '' },
      })
        .sort({ followUpDate: 1, followUpTime: 1 })
        .limit(10)
        .lean(),
    ]);

  const activeSecondsToday = todaySessions.reduce((acc, s) => acc + (s.activeSeconds || 0), 0);
  const breakSecondsToday = todaySessions.reduce((acc, s) => acc + (s.totalBreakSeconds || 0), 0);
  const firstLoginToday = todaySessions.length ? todaySessions[todaySessions.length - 1].loginAt : null;

  const summary = taskAgg[0] || {
    totalAssigned: 0,
    completedTasks: 0,
    openTasks: 0,
    convertedLeads: 0,
    pendingFollowUps: 0,
    activeLeads: 0,
  };

  return {
    account: {
      id: employee._id,
      name: employee.name,
      email: employee.email,
      presence: employee.presence,
      lastLoginAt: firstLoginToday || employee.lastLoginAt,
      lastLogoutAt: employee.lastLogoutAt,
      activeSecondsToday,
      breakSecondsToday,
      todaySessions,
    },
    payroll: {
      monthlySalary: employee.monthlySalary || 0,
      incentiveAmount: employee.incentiveAmount || 0,
      dailyTarget: employee.dailyTarget || 25,
      completedTodayCount,
    },
    summary,
    charts: {
      statusBreakdown: statusAgg.map((s) => ({ status: s._id, count: s.count })),
      cityBreakdown: cityAgg.map((c) => ({ city: c._id, count: c.count })),
      concernBreakdown: concernAgg.map((c) => ({ concern: c._id, count: c.count })),
      dailyProgress: dailyAgg.map((d) => ({ date: d._id, count: d.count })),
    },
    dueFollowUps,
  };
};

export const getEmployeeBatches = async (employeeId: string) => {
  return TaskBatch.find({ assignedTo: employeeId }).sort({ createdAt: -1 }).lean();
};

const syncBatchCounts = async (batchId: string | mongoose.Types.ObjectId) => {
  const [rowCount, doneCount] = await Promise.all([
    TaskRow.countDocuments({ batch: batchId }),
    TaskRow.countDocuments({ batch: batchId, isCompleted: true }),
  ]);
  const batch = await TaskBatch.findById(batchId);
  if (batch) {
    batch.rowCount = rowCount;
    batch.doneCount = doneCount;
    if (batch.status === 'pending' && doneCount > 0) {
      batch.status = 'in_progress';
    }
    await batch.save();
  }
  return { rowCount, doneCount };
};

export const getBatchRows = async (
  employeeId: string,
  batchId: string,
  query: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    followUpFrom?: string;
    followUpTo?: string;
    followUpTime?: string;
  }
) => {
  const batch = await TaskBatch.findOne({ _id: batchId, assignedTo: employeeId }).lean();
  if (!batch) throw new AppError('Task batch not found', 404);

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = { batch: batchId, assignedTo: employeeId };

  if (query.status && query.status !== 'All') {
    if (query.status === 'Open') filter.isCompleted = false;
    else if (query.status === 'Completed') filter.isCompleted = true;
    else filter.status = query.status;
  }

  if (query.followUpFrom || query.followUpTo) {
    const fFilter: Record<string, string> = {};
    if (query.followUpFrom) fFilter.$gte = query.followUpFrom;
    if (query.followUpTo) fFilter.$lte = query.followUpTo;
    filter.followUpDate = fFilter;
  }

  if (query.followUpTime) {
    filter.followUpTime = query.followUpTime;
  }

  if (query.search && query.search.trim()) {
    const safe = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [
      { name: safe },
      { phone: safe },
      { whatsapp: safe },
      { email: safe },
      { city: safe },
      { state: safe },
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

export const resyncBatchColumns = async (employeeId: string, batchId: string) => {
  const batch = await TaskBatch.findOne({ _id: batchId, assignedTo: employeeId });
  if (!batch) throw new AppError('Task batch not found', 404);

  const rows = await TaskRow.find({ batch: batchId, assignedTo: employeeId });
  const colSet = new Set<string>(batch.columns || []);
  const ops: mongoose.AnyBulkWriteOperation<Record<string, unknown>>[] = [];

  for (const row of rows) {
    const raw = (row.rawData || {}) as Record<string, string>;
    Object.keys(raw).forEach((k) => colSet.add(k));
    const entries = Object.entries(raw);
    const findVal = (keys: string[]) => {
      for (const k of keys) {
        const match = entries.find(([rk]) => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === k);
        if (match && match[1]) return String(match[1]).trim();
      }
      return '';
    };

    const updates: Record<string, string> = {};
    if (!row.phone) {
      const p = findVal(['phone', 'phonenumber', 'mobile', 'mobileno', 'contact']);
      if (p) updates.phone = p;
    }
    if (!row.whatsapp) {
      const w = findVal(['whatsapp', 'whatsappno', 'wa']) || updates.phone || row.phone || '';
      if (w) updates.whatsapp = w;
    }
    if (!row.email) {
      const e = findVal(['email', 'emailaddress', 'mail']).toLowerCase();
      if (e) updates.email = e;
    }
    if (!row.city) {
      const c = findVal(['city', 'town', 'district']);
      if (c) updates.city = c;
    }
    if (!row.state) {
      const s = findVal(['state', 'province']);
      if (s) updates.state = s;
    }
    if (!row.pincode) {
      const pin = findVal(['pincode', 'pin', 'zip', 'zipcode']);
      if (pin) updates.pincode = pin;
    }
    if (!row.concern) {
      const con = findVal(['concern', 'productinquiry', 'product', 'inquiry', 'requirement']);
      if (con) updates.concern = con;
    }

    if (Object.keys(updates).length > 0) {
      ops.push({
        updateOne: {
          filter: { _id: row._id },
          update: { $set: updates },
        },
      });
    }
  }

  if (ops.length > 0) {
    await TaskRow.bulkWrite(ops);
  }

  batch.columns = Array.from(colSet);
  await batch.save();
  return { columns: batch.columns, resyncedCount: ops.length };
};

export const getTaskRowById = async (employeeId: string, rowId: string) => {
  const row = await TaskRow.findOne({ _id: rowId, assignedTo: employeeId }).populate('batch').lean();
  if (!row) throw new AppError('Task lead row not found', 404);
  return row;
};

export const updateTaskRow = async (
  employeeId: string,
  employeeName: string,
  rowId: string,
  data: {
    status?: (typeof TASK_ROW_STATUSES)[number];
    newRemark?: string;
    followUpDate?: string;
    followUpTime?: string;
    removeFollowUp?: boolean;
    name?: string;
    phone?: string;
    whatsapp?: string;
    email?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gender?: string;
    concern?: string;
  }
) => {
  const row = await TaskRow.findOne({ _id: rowId, assignedTo: employeeId });
  if (!row) throw new AppError('Task lead row not found', 404);

  const batch = await TaskBatch.findById(row.batch);
  if (batch?.status === 'submitted') {
    throw new AppError('This batch is submitted and locked. Ask Admin to reopen it.', 403);
  }

  if (data.name !== undefined) row.name = data.name.trim();
  if (data.phone !== undefined) row.phone = data.phone.trim();
  if (data.whatsapp !== undefined) row.whatsapp = data.whatsapp.trim();
  if (data.email !== undefined) row.email = data.email.trim().toLowerCase();
  if (data.city !== undefined) row.city = data.city.trim();
  if (data.state !== undefined) row.state = data.state.trim();
  if (data.pincode !== undefined) row.pincode = data.pincode.trim();
  if (data.gender !== undefined) row.gender = data.gender.trim();
  if (data.concern !== undefined) row.concern = data.concern.trim();

  if (data.status && (TASK_ROW_STATUSES as readonly string[]).includes(data.status)) {
    row.status = data.status;
    row.isCompleted = data.status === 'Paid / Converted' || data.status === 'Closed';
    if (row.isCompleted && !row.completedAt) {
      row.completedAt = new Date();
    } else if (!row.isCompleted) {
      row.completedAt = undefined;
    }
  }

  if (data.removeFollowUp) {
    row.followUpDate = undefined;
    row.followUpTime = undefined;
    row.remarks.push({
      text: 'Follow-up schedule removed',
      byId: employeeId,
      byName: employeeName,
      byRole: 'EMPLOYEE',
      at: new Date(),
    });
  } else {
    if (data.followUpDate !== undefined) row.followUpDate = data.followUpDate;
    if (data.followUpTime !== undefined) row.followUpTime = data.followUpTime;
  }

  if (data.newRemark && data.newRemark.trim()) {
    const cleanText = data.newRemark.trim();
    row.latestRemark = cleanText;
    row.remarks.push({
      text: cleanText,
      byId: employeeId,
      byName: employeeName,
      byRole: 'EMPLOYEE',
      at: new Date(),
    });
  }

  await row.save();
  await syncBatchCounts(row.batch);

  return row;
};

export const convertTaskRow = async (
  employeeId: string,
  employeeName: string,
  rowId: string,
  targetModule: 'customers' | 'inquiries' | 'distributors'
) => {
  const row = await TaskRow.findOne({ _id: rowId, assignedTo: employeeId });
  if (!row) throw new AppError('Task lead row not found', 404);

  const historyText = (row.remarks || [])
    .map(
      (r: { at: Date; byName: string; byRole: string; text: string }) =>
        `[${new Date(r.at).toLocaleString('en-IN')}] ${r.byName} (${r.byRole}): ${r.text}`
    )
    .join('\n');

  let createdRecordId = '';
  const safeEmail = row.email || `lead-${row._id}@vinayakenterprisess.agency`;

  if (targetModule === 'customers' || targetModule === 'distributors') {
    const customer = await Customer.create({
      name: row.name,
      company: row.concern || row.name,
      email: safeEmail,
      phone: row.phone || row.whatsapp,
      type: targetModule === 'distributors' ? 'distributor' : 'customer',
      address: {
        city: row.city,
        state: row.state,
        zipCode: row.pincode,
        country: 'India',
      },
      notes: historyText || row.latestRemark || 'Converted from Employee Task Sheet',
      isActive: true,
    });
    createdRecordId = String(customer._id);
  } else if (targetModule === 'inquiries') {
    const inquiry = await Inquiry.create({
      type: 'product_inquiry',
      name: row.name,
      email: safeEmail,
      phone: row.phone || row.whatsapp,
      company: row.city ? `${row.city}${row.state ? `, ${row.state}` : ''}` : undefined,
      subject: row.concern || 'Converted Employee Lead Inquiry',
      message: historyText || row.latestRemark || `Inquiry for ${row.concern || 'Scientific Equipment'}`,
      status: 'in_progress',
    });
    createdRecordId = String(inquiry._id);
  }

  const labelMap = {
    customers: 'Customers / Orders',
    inquiries: 'Inquiries / Appointments',
    distributors: 'Distributors / Partners',
  };

  row.convertedTo = {
    module: labelMap[targetModule],
    recordId: createdRecordId,
    convertedAt: new Date(),
    convertedByName: employeeName,
  };
  row.status = 'Paid / Converted';
  row.isCompleted = true;
  row.completedAt = new Date();
  row.latestRemark = `Converted to ${labelMap[targetModule]}`;
  row.remarks.push({
    text: `Converted to ${labelMap[targetModule]} (Record #${createdRecordId})`,
    byId: employeeId,
    byName: employeeName,
    byRole: 'EMPLOYEE',
    at: new Date(),
  });

  await row.save();
  await syncBatchCounts(row.batch);

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'LEAD_CONVERTED',
    targetType: 'TaskRow',
    targetId: String(row._id),
    details: { targetModule, createdRecordId, leadName: row.name },
  });

  return row;
};

export const unconvertTaskRow = async (
  employeeId: string,
  employeeName: string,
  rowId: string
) => {
  const row = await TaskRow.findOne({ _id: rowId, assignedTo: employeeId });
  if (!row) throw new AppError('Task lead row not found', 404);
  if (!row.convertedTo?.module) {
    throw new AppError('This lead is not converted', 400);
  }

  const batch = await TaskBatch.findById(row.batch);
  if (batch?.status === 'submitted') {
    throw new AppError('This batch is submitted and locked. Ask Admin to reopen it.', 403);
  }

  const prevModule = row.convertedTo.module;
  const prevRecordId = row.convertedTo.recordId;

  if (prevRecordId) {
    if (prevModule.includes('Inquiries')) {
      await Inquiry.findByIdAndDelete(prevRecordId).catch(() => {});
    } else {
      await Customer.findByIdAndDelete(prevRecordId).catch(() => {});
    }
  }

  row.convertedTo = undefined;
  row.status = 'Contacted';
  row.isCompleted = false;
  row.completedAt = undefined;
  row.latestRemark = `Conversion reverted from ${prevModule}`;
  row.remarks.push({
    text: `Conversion reverted from ${prevModule} back to active lead`,
    byId: employeeId,
    byName: employeeName,
    byRole: 'EMPLOYEE',
    at: new Date(),
  });

  await row.save();
  await syncBatchCounts(row.batch);

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'LEAD_UNCONVERTED',
    targetType: 'TaskRow',
    targetId: String(row._id),
    details: { prevModule, prevRecordId, leadName: row.name },
  });

  return row;
};

export const bulkMarkContacted = async (
  employeeId: string,
  employeeName: string,
  rowIds: string[]
) => {
  if (!rowIds.length) return { updated: 0 };

  const now = new Date();
  const remarkEntry = {
    text: 'Contacted via WhatsApp Bulk Sender',
    byId: employeeId,
    byName: employeeName,
    byRole: 'EMPLOYEE' as const,
    at: now,
  };

  const result = await TaskRow.updateMany(
    { _id: { $in: rowIds }, assignedTo: employeeId, status: 'New Lead' },
    {
      $set: { status: 'Contacted', latestRemark: remarkEntry.text },
      $push: { remarks: remarkEntry },
    }
  );

  return { updated: result.modifiedCount };
};

export const bulkTransferLeads = async (
  employeeId: string,
  employeeName: string,
  data: {
    targetEmployeeId: string;
    targetBatchId?: string;
    newBatchTitle?: string;
    sourceBatchId: string;
    rowIds?: string[];
    srFrom?: number;
    srTo?: number;
    transferNote?: string;
  }
) => {
  if (data.targetEmployeeId === employeeId) {
    throw new AppError('Cannot transfer leads to yourself', 400);
  }

  const targetEmp = await Employee.findById(data.targetEmployeeId);
  if (!targetEmp || targetEmp.status === 'Banned') {
    throw new AppError('Target employee not found or inactive', 404);
  }

  const matchQuery: Record<string, unknown> = {
    assignedTo: employeeId,
    batch: data.sourceBatchId,
  };

  if (data.rowIds && data.rowIds.length > 0) {
    matchQuery._id = { $in: data.rowIds.map((id) => new mongoose.Types.ObjectId(id)) };
  } else if (data.srFrom !== undefined && data.srTo !== undefined) {
    const minSr = Math.min(Number(data.srFrom), Number(data.srTo));
    const maxSr = Math.max(Number(data.srFrom), Number(data.srTo));
    matchQuery.srNo = { $gte: minSr, $lte: maxSr };
  } else {
    throw new AppError('Select rows or specify Sr # range to transfer', 400);
  }

  const count = await TaskRow.countDocuments(matchQuery);
  if (count === 0) {
    throw new AppError('No matching leads found to transfer', 404);
  }

  let destBatchId = data.targetBatchId;
  if (!destBatchId) {
    const sourceBatch = await TaskBatch.findById(data.sourceBatchId).lean();
    const newBatch = await TaskBatch.create({
      title: data.newBatchTitle?.trim() || `Transferred from ${employeeName}: ${sourceBatch?.title || 'Leads'}`,
      description: data.transferNote?.trim() || `Transferred ${count} leads from ${employeeName}`,
      type: sourceBatch?.type || 'sheet',
      priority: sourceBatch?.priority || 'medium',
      assignedTo: targetEmp._id,
      assignedByName: employeeName,
      columns: sourceBatch?.columns || [],
      rowCount: count,
      doneCount: 0,
      status: 'pending',
    });
    destBatchId = String(newBatch._id);
  }

  const now = new Date();
  const transferText = data.transferNote?.trim()
    ? `Transferred from ${employeeName} — Note: ${data.transferNote.trim()}`
    : `Transferred from ${employeeName}`;

  await TaskRow.updateMany(matchQuery, {
    $set: {
      assignedTo: targetEmp._id,
      batch: destBatchId,
      transferredFrom: {
        employeeId: new mongoose.Types.ObjectId(employeeId),
        employeeName,
        batchId: new mongoose.Types.ObjectId(data.sourceBatchId),
        at: now,
        note: data.transferNote?.trim(),
      },
    },
    $push: {
      remarks: {
        text: transferText,
        byId: employeeId,
        byName: employeeName,
        byRole: 'SYSTEM',
        at: now,
      },
    },
  });

  await Promise.all([syncBatchCounts(data.sourceBatchId), syncBatchCounts(destBatchId)]);

  await EmployeeAlert.create({
    title: `${count} Leads Transferred to You`,
    message: `${employeeName} transferred ${count} leads to your account.${data.transferNote ? ` Note: ${data.transferNote}` : ''}`,
    type: 'task_transfer',
    priority: 'high',
    requireAck: false,
    playSound: true,
    recipients: [{ employee: targetEmp._id }],
    createdByName: employeeName,
    link: `/employee/tasks?batchId=${destBatchId}`,
  });

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'LEADS_BULK_TRANSFERRED',
    targetType: 'TaskBatch',
    targetId: destBatchId,
    details: {
      count,
      fromEmployee: employeeName,
      toEmployee: targetEmp.name,
      sourceBatchId: data.sourceBatchId,
    },
  });

  return { transferredCount: count, targetBatchId: destBatchId };
};

export const submitBatchToAdmin = async (
  employeeId: string,
  employeeName: string,
  batchId: string
) => {
  const batch = await TaskBatch.findOne({ _id: batchId, assignedTo: employeeId });
  if (!batch) throw new AppError('Task batch not found', 404);

  batch.status = 'submitted';
  batch.submittedAt = new Date();
  await batch.save();

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'TASK_BATCH_SUBMITTED',
    targetType: 'TaskBatch',
    targetId: batchId,
    details: { title: batch.title, doneCount: batch.doneCount, rowCount: batch.rowCount },
  });

  return batch;
};

export const getEmployeeAlerts = async (employeeId: string) => {
  const todayIST = getISTDateString();
  const empObjId = new mongoose.Types.ObjectId(employeeId);

  const [alerts, dueFollowUps] = await Promise.all([
    EmployeeAlert.find({ 'recipients.employee': empObjId }).sort({ createdAt: -1 }).limit(30).lean(),
    TaskRow.find({
      assignedTo: empObjId,
      isCompleted: false,
      followUpDate: { $lte: todayIST, $ne: '' },
    })
      .select('name phone concern status followUpDate followUpTime latestRemark batch')
      .sort({ followUpDate: 1, followUpTime: 1 })
      .limit(20)
      .lean(),
  ]);

  const formattedAlerts = alerts.map((a) => {
    const rec = (a.recipients || []).find((r: { employee: mongoose.Types.ObjectId }) => String(r.employee) === employeeId);
    return {
      ...a,
      readAt: rec?.readAt,
      acknowledgedAt: rec?.acknowledgedAt,
    };
  });

  return { alerts: formattedAlerts, dueFollowUps };
};

export const acknowledgeAlert = async (employeeId: string, alertId: string) => {
  const now = new Date();
  await EmployeeAlert.updateOne(
    { _id: alertId, 'recipients.employee': employeeId },
    { $set: { 'recipients.$.readAt': now, 'recipients.$.acknowledgedAt': now } }
  );
  return { acknowledged: true };
};

export const getEmployeePermittedLeads = async (page = 1, limit = 25, search?: string) => {
  const skip = (Math.max(1, page) - 1) * limit;
  const filter: Record<string, unknown> = {};
  if (search) {
    const safe = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: safe }, { email: safe }, { phone: safe }, { company: safe }];
  }
  const [leads, total] = await Promise.all([
    Lead.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Lead.countDocuments(filter),
  ]);
  return { leads, total, page, limit, pages: Math.ceil(total / limit) || 1 };
};

export const getEmployeePermittedCustomers = async (page = 1, limit = 25, search?: string) => {
  const skip = (Math.max(1, page) - 1) * limit;
  const filter: Record<string, unknown> = {};
  if (search) {
    const safe = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: safe }, { company: safe }, { email: safe }, { phone: safe }];
  }
  const [customers, total] = await Promise.all([
    Customer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Customer.countDocuments(filter),
  ]);
  return { customers, total, page, limit, pages: Math.ceil(total / limit) || 1 };
};

export const createEmployeeCustomer = async (
  employeeId: string,
  employeeName: string,
  data: {
    name: string;
    company: string;
    email: string;
    phone?: string;
    type?: 'customer' | 'dealer' | 'distributor' | 'institution' | 'school' | 'college';
    address?: { street?: string; city?: string; state?: string; country?: string; zipCode?: string };
    contactPerson?: string;
    notes?: string;
  }
) => {
  const customer = await Customer.create({
    name: data.name.trim(),
    company: data.company.trim(),
    email: data.email.trim().toLowerCase(),
    phone: data.phone?.trim(),
    type: data.type || 'customer',
    address: data.address,
    contactPerson: data.contactPerson?.trim(),
    notes: data.notes?.trim(),
    isActive: true,
  });

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'CUSTOMER_CREATED',
    targetType: 'Customer',
    targetId: String(customer._id),
    details: { name: customer.name, company: customer.company },
  });

  return customer;
};

export const updateEmployeeCustomer = async (
  employeeId: string,
  employeeName: string,
  customerId: string,
  data: {
    name?: string;
    company?: string;
    email?: string;
    phone?: string;
    type?: 'customer' | 'dealer' | 'distributor' | 'institution' | 'school' | 'college';
    address?: { street?: string; city?: string; state?: string; country?: string; zipCode?: string };
    contactPerson?: string;
    notes?: string;
  }
) => {
  const customer = await Customer.findByIdAndUpdate(
    customerId,
    {
      $set: {
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(data.company !== undefined && { company: data.company.trim() }),
        ...(data.email !== undefined && { email: data.email.trim().toLowerCase() }),
        ...(data.phone !== undefined && { phone: data.phone.trim() }),
        ...(data.type !== undefined && { type: data.type }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.contactPerson !== undefined && { contactPerson: data.contactPerson.trim() }),
        ...(data.notes !== undefined && { notes: data.notes.trim() }),
      },
    },
    { new: true }
  );
  if (!customer) throw new AppError('Customer not found', 404);

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'CUSTOMER_UPDATED',
    targetType: 'Customer',
    targetId: customerId,
    details: { name: customer.name },
  });

  return customer;
};

export const deleteEmployeeCustomer = async (
  employeeId: string,
  employeeName: string,
  customerId: string
) => {
  const customer = await Customer.findByIdAndDelete(customerId);
  if (!customer) throw new AppError('Customer not found', 404);

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'CUSTOMER_DELETED',
    targetType: 'Customer',
    targetId: customerId,
    details: { name: customer.name, company: customer.company },
  });

  return { deleted: true };
};

export const getEmployeePermittedInquiries = async (page = 1, limit = 25, search?: string) => {
  const skip = (Math.max(1, page) - 1) * limit;
  const filter: Record<string, unknown> = {};
  if (search) {
    const safe = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: safe }, { email: safe }, { phone: safe }, { subject: safe }];
  }
  const [inquiries, total] = await Promise.all([
    Inquiry.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Inquiry.countDocuments(filter),
  ]);
  return { inquiries, total, page, limit, pages: Math.ceil(total / limit) || 1 };
};

export const getEmployeePermittedProducts = async (page = 1, limit = 25, search?: string) => {
  const skip = (Math.max(1, page) - 1) * limit;
  const filter: Record<string, unknown> = {};
  if (search) {
    const safe = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: safe }, { sku: safe }];
  }
  const [products, total] = await Promise.all([
    Product.find(filter).populate('category', 'name slug').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  return { products, total, page, limit, pages: Math.ceil(total / limit) || 1 };
};

export const getEmployeeCategories = async () => {
  return Category.find({ isActive: true }).select('name slug').sort({ order: 1, name: 1 }).lean();
};

export const createEmployeeProduct = async (
  employeeId: string,
  employeeName: string,
  data: {
    name: string;
    sku: string;
    category: string;
    shortDescription: string;
    longDescription?: string;
    price?: number;
    priceUnit?: string;
    status?: 'draft' | 'published';
  }
) => {
  const baseSlug = generateSlug(data.name);
  const slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  const product = await Product.create({
    name: data.name.trim(),
    sku: data.sku.trim(),
    category: data.category,
    slug,
    shortDescription: data.shortDescription.trim(),
    longDescription: (data.longDescription || data.shortDescription).trim(),
    price: data.price ? Number(data.price) : undefined,
    priceUnit: data.priceUnit?.trim() || 'piece',
    status: data.status || 'draft',
  });

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'PRODUCT_CREATED',
    targetType: 'Product',
    targetId: String(product._id),
    details: { name: product.name, sku: product.sku },
  });

  return product;
};

export const updateEmployeeProduct = async (
  employeeId: string,
  employeeName: string,
  productId: string,
  data: {
    name?: string;
    sku?: string;
    category?: string;
    shortDescription?: string;
    longDescription?: string;
    price?: number;
    priceUnit?: string;
    status?: 'draft' | 'published';
  }
) => {
  const product = await Product.findByIdAndUpdate(
    productId,
    {
      $set: {
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(data.sku !== undefined && { sku: data.sku.trim() }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.shortDescription !== undefined && { shortDescription: data.shortDescription.trim() }),
        ...(data.longDescription !== undefined && { longDescription: data.longDescription.trim() }),
        ...(data.price !== undefined && { price: data.price ? Number(data.price) : undefined }),
        ...(data.priceUnit !== undefined && { priceUnit: data.priceUnit.trim() }),
        ...(data.status !== undefined && { status: data.status }),
      },
    },
    { new: true }
  );
  if (!product) throw new AppError('Product not found', 404);

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'PRODUCT_UPDATED',
    targetType: 'Product',
    targetId: productId,
    details: { name: product.name },
  });

  return product;
};

export const deleteEmployeeProduct = async (
  employeeId: string,
  employeeName: string,
  productId: string
) => {
  const product = await Product.findByIdAndDelete(productId);
  if (!product) throw new AppError('Product not found', 404);

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'PRODUCT_DELETED',
    targetType: 'Product',
    targetId: productId,
    details: { name: product.name, sku: product.sku },
  });

  return { deleted: true };
};

export const getEmployeePermittedBlogs = async (page = 1, limit = 25, search?: string) => {
  const skip = (Math.max(1, page) - 1) * limit;
  const filter: Record<string, unknown> = {};
  if (search) {
    const safe = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ title: safe }, { category: safe }];
  }
  const [blogs, total] = await Promise.all([
    Blog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Blog.countDocuments(filter),
  ]);
  return { blogs, total, page, limit, pages: Math.ceil(total / limit) || 1 };
};

export const createEmployeeBlog = async (
  employeeId: string,
  employeeName: string,
  data: {
    title: string;
    content: string;
    excerpt?: string;
    category?: string;
    tags?: string[];
    status?: 'draft' | 'published';
  }
) => {
  const baseSlug = generateSlug(data.title);
  const slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  const status = data.status || 'draft';

  const blog = await Blog.create({
    title: data.title.trim(),
    slug,
    content: data.content,
    excerpt: data.excerpt?.trim(),
    category: data.category?.trim() || 'Lab Guide',
    tags: Array.isArray(data.tags) ? data.tags : [],
    author: new mongoose.Types.ObjectId(employeeId),
    status,
    publishedAt: status === 'published' ? new Date() : undefined,
  });

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'BLOG_CREATED',
    targetType: 'Blog',
    targetId: String(blog._id),
    details: { title: blog.title },
  });

  return blog;
};

export const updateEmployeeBlog = async (
  employeeId: string,
  employeeName: string,
  blogId: string,
  data: {
    title?: string;
    content?: string;
    excerpt?: string;
    category?: string;
    tags?: string[];
    status?: 'draft' | 'published';
  }
) => {
  const blog = await Blog.findByIdAndUpdate(
    blogId,
    {
      $set: {
        ...(data.title !== undefined && { title: data.title.trim() }),
        ...(data.content !== undefined && { content: data.content }),
        ...(data.excerpt !== undefined && { excerpt: data.excerpt.trim() }),
        ...(data.category !== undefined && { category: data.category.trim() }),
        ...(data.tags !== undefined && { tags: data.tags }),
        ...(data.status !== undefined && {
          status: data.status,
          ...(data.status === 'published' && { publishedAt: new Date() }),
        }),
      },
    },
    { new: true }
  );
  if (!blog) throw new AppError('Blog post not found', 404);

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'BLOG_UPDATED',
    targetType: 'Blog',
    targetId: blogId,
    details: { title: blog.title },
  });

  return blog;
};

export const deleteEmployeeBlog = async (
  employeeId: string,
  employeeName: string,
  blogId: string
) => {
  const blog = await Blog.findByIdAndDelete(blogId);
  if (!blog) throw new AppError('Blog post not found', 404);

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'BLOG_DELETED',
    targetType: 'Blog',
    targetId: blogId,
    details: { title: blog.title },
  });

  return { deleted: true };
};

export const getEmployeePermittedRFQs = async (page = 1, limit = 25) => {
  const skip = (Math.max(1, page) - 1) * limit;
  const [rfqs, total] = await Promise.all([
    RFQ.find().populate('product', 'name sku').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    RFQ.countDocuments(),
  ]);
  return { rfqs, total, page, limit, pages: Math.ceil(total / limit) || 1 };
};

export const getEmployeePermittedCatalogues = async () => {
  return Catalogue.find({ isActive: true }).sort({ createdAt: -1 }).lean();
};

export const sendEmployeeLeadEmail = async (
  employeeId: string,
  employeeName: string,
  employeeEmail: string,
  data: {
    rowId?: string;
    to: string;
    fromEmail?: string;
    subject: string;
    body: string;
    catalogueIds?: string[];
  }
) => {
  if (!data.to || !data.to.includes('@')) {
    throw new AppError('Valid recipient email address is required', 400);
  }
  if (!data.subject?.trim() || !data.body?.trim()) {
    throw new AppError('Subject and email message are required', 400);
  }

  const catalogues = data.catalogueIds?.length
    ? await Catalogue.find({ _id: { $in: data.catalogueIds }, isActive: true }).lean()
    : [];

  const attachments = catalogues
    .map((c) => {
      const safeUrl = sanitizeExternalUrl(c.file?.url);
      if (!safeUrl) return null;
      const baseName = (c.file?.filename || c.title || 'catalogue').replace(/[^a-z0-9-_\.]/gi, '_');
      const filename = baseName.toLowerCase().endsWith('.pdf') ? baseName : `${baseName}.pdf`;
      return { filename, path: safeUrl };
    })
    .filter((a): a is { filename: string; path: string } => Boolean(a));

  const pdfLinksText = catalogues
    .map((c) => `• ${c.title}: ${c.file?.url}`)
    .join('\n');

  const fullText = pdfLinksText ? `${data.body.trim()}\n\nAttached Catalogues / Pricing Lists:\n${pdfLinksText}` : data.body.trim();
  const safeHtmlBody = data.body
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');

  const pdfLinksHtml = catalogues.length
    ? `<hr style="margin:16px 0;border:none;border-top:1px solid #e2e8f0;"/><p style="font-size:13px;font-weight:bold;">Product Catalogues &amp; Pricing Lists:</p><ul>${catalogues
        .map((c) => `<li><a href="${c.file?.url}">${c.title} (PDF)</a></li>`)
        .join('')}</ul>`
    : '';

  const smtpReady = isEmailConfigured();
  if (smtpReady) {
    await sendEmail({
      to: data.to.trim(),
      replyTo: data.fromEmail?.trim() || employeeEmail,
      subject: data.subject.trim(),
      text: fullText,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1e293b;line-height:1.6;">${safeHtmlBody}${pdfLinksHtml}</div>`,
      attachments,
    });
  }

  if (data.rowId) {
    const row = await TaskRow.findOne({ _id: data.rowId, assignedTo: employeeId });
    if (row) {
      const noteText = `Email ${smtpReady ? 'sent' : 'composed'} to ${data.to.trim()} — Subject: ${data.subject.trim()}${
        catalogues.length ? ` (PDFs: ${catalogues.map((c) => c.title).join(', ')})` : ''
      }`;
      row.latestRemark = noteText;
      row.remarks.push({
        text: noteText,
        byId: employeeId,
        byName: employeeName,
        byRole: 'EMPLOYEE',
        at: new Date(),
      });
      if (row.status === 'New Lead') {
        row.status = 'Contacted';
      }
      await row.save();
    }
  }

  await logAudit({
    actorId: employeeId,
    actorName: employeeName,
    actorRole: 'EMPLOYEE',
    action: 'LEAD_EMAIL_SENT',
    targetType: 'TaskRow',
    targetId: data.rowId || data.to,
    details: { to: data.to, subject: data.subject, attachmentCount: attachments.length, smtpReady },
  });

  return {
    sentViaSmtp: smtpReady,
    attachmentCount: attachments.length,
    mailtoUrl: `mailto:${encodeURIComponent(data.to.trim())}?subject=${encodeURIComponent(
      data.subject.trim()
    )}&body=${encodeURIComponent(fullText)}`,
  };
};

export const getCoEmployees = async (currentEmployeeId: string) => {
  const employees = await Employee.find({ _id: { $ne: currentEmployeeId }, status: 'Active' })
    .select('name email presence')
    .sort({ name: 1 })
    .lean();
  const batches = await TaskBatch.find({
    assignedTo: { $in: employees.map((e) => e._id) },
    status: { $ne: 'submitted' },
  })
    .select('title assignedTo rowCount doneCount')
    .sort({ createdAt: -1 })
    .lean();
  return { employees, batches };
};
