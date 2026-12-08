import AdminAuditLog from '../models/AdminAuditLog';
import { escapeRegex } from '../utils/helpers';

export interface LogAuditInput {
  actorId: string;
  actorName: string;
  actorRole: 'ADMIN' | 'EMPLOYEE' | 'SYSTEM';
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export const logAudit = async (input: LogAuditInput): Promise<void> => {
  try {
    await AdminAuditLog.create(input);
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
};

export const getAuditLogs = async (query: {
  page?: number;
  limit?: number;
  actorRole?: string;
  actorId?: string;
  action?: string;
  search?: string;
}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (query.actorRole) filter.actorRole = query.actorRole;
  if (query.actorId) filter.actorId = query.actorId;
  if (query.action) filter.action = query.action;
  if (query.search) {
    const safe = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ actorName: safe }, { action: safe }, { targetType: safe }];
  }

  const [logs, total] = await Promise.all([
    AdminAuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    AdminAuditLog.countDocuments(filter),
  ]);

  return {
    logs,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 1,
  };
};
