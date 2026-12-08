import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/helpers';
import Admin from '../models/Admin';
import Employee from '../models/Employee';
import EmployeeSession from '../models/EmployeeSession';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    name?: string;
    email: string;
    role: string;
    permissions: string[];
  };
  employee?: {
    id: string;
    name: string;
    email: string;
    role: 'EMPLOYEE';
    permissions: string[];
    idleTimeoutMinutes: number;
    sessionId?: string;
  };
}

/** Sets req.user when a valid token is present; does not fail when absent. */
export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return next();

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: string;
      email: string;
      role: string;
      permissions: string[];
    };
    const admin = await Admin.findById(decoded.id).select('-password');
    if (admin?.isActive) {
      req.user = {
        id: admin._id.toString(),
        email: admin.email,
        role: admin.role,
        permissions: admin.permissions,
      };
    }
  } catch {
    // ignore invalid token on public routes
  }
  next();
};

export const protect = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new AppError('Not authorized, no token', 401));
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: string;
      email: string;
      role: string;
      permissions: string[];
    };
    if (decoded.role === 'EMPLOYEE') {
      return next(new AppError('Forbidden: admin access required', 403));
    }
    const admin = await Admin.findById(decoded.id).select('-password');
    if (!admin || !admin.isActive) {
      return next(new AppError('Admin not found or inactive', 401));
    }
    const effectivePermissions =
      admin.role === 'super_admin'
        ? Array.from(new Set([...(admin.permissions || []), 'employees:manage', 'tasks:manage', 'users:manage']))
        : admin.role === 'admin'
        ? Array.from(new Set([...(admin.permissions || []), 'employees:manage', 'tasks:manage']))
        : admin.permissions || [];

    req.user = {
      id: admin._id.toString(),
      name: admin.name,
      email: admin.email,
      role: admin.role,
      permissions: effectivePermissions,
    };
    next();
  } catch {
    next(new AppError('Not authorized, token failed', 401));
  }
};

export const authorize = (...permissions: string[]) => {
  return (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Not authorized', 401));
    }
    if (req.user.role === 'super_admin') {
      return next();
    }
    const hasPermission = permissions.some((p) => req.user!.permissions.includes(p));
    if (!hasPermission) {
      return next(new AppError('Forbidden: insufficient permissions', 403));
    }
    next();
  };
};

export const protectEmployee = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new AppError('Not authorized, no token', 401));
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      id: string;
      email: string;
      role: string;
      sessionId?: string;
    };

    if (decoded.role !== 'EMPLOYEE') {
      return next(new AppError('Forbidden: employee portal requires employee credentials', 403));
    }

    const employee = await Employee.findById(decoded.id).select('-password');
    if (!employee) {
      return next(new AppError('Employee account not found', 401));
    }
    if (employee.status === 'Banned') {
      return next(new AppError('Your account has been suspended/banned by Admin', 403));
    }

    if (decoded.sessionId) {
      const session = await EmployeeSession.findById(decoded.sessionId);
      if (!session || session.status === 'ended') {
        return next(new AppError('Session expired or logged out. Please login again.', 401));
      }
    }

    req.employee = {
      id: employee._id.toString(),
      name: employee.name,
      email: employee.email,
      role: 'EMPLOYEE',
      permissions: employee.permissions || [],
      idleTimeoutMinutes: employee.idleTimeoutMinutes || 30,
      sessionId: decoded.sessionId,
    };
    next();
  } catch {
    next(new AppError('Not authorized, token failed', 401));
  }
};

export const authorizeEmployee = (...modules: string[]) => {
  return (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.employee) {
      return next(new AppError('Not authorized', 401));
    }
    const hasPermission = modules.some((m) => req.employee!.permissions.includes(m));
    if (!hasPermission) {
      return next(new AppError('Forbidden: module permission required', 403));
    }
    next();
  };
};
