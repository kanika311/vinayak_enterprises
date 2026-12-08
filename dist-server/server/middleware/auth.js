"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authorizeEmployee = exports.protectEmployee = exports.authorize = exports.protect = exports.optionalAuth = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const helpers_1 = require("../utils/helpers");
const Admin_1 = __importDefault(require("../models/Admin"));
const Employee_1 = __importDefault(require("../models/Employee"));
const EmployeeSession_1 = __importDefault(require("../models/EmployeeSession"));
/** Sets req.user when a valid token is present; does not fail when absent. */
const optionalAuth = async (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer '))
        return next();
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
        const admin = await Admin_1.default.findById(decoded.id).select('-password');
        if (admin?.isActive) {
            req.user = {
                id: admin._id.toString(),
                email: admin.email,
                role: admin.role,
                permissions: admin.permissions,
            };
        }
    }
    catch {
        // ignore invalid token on public routes
    }
    next();
};
exports.optionalAuth = optionalAuth;
const protect = async (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return next(new helpers_1.AppError('Not authorized, no token', 401));
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
        if (decoded.role === 'EMPLOYEE') {
            return next(new helpers_1.AppError('Forbidden: admin access required', 403));
        }
        const admin = await Admin_1.default.findById(decoded.id).select('-password');
        if (!admin || !admin.isActive) {
            return next(new helpers_1.AppError('Admin not found or inactive', 401));
        }
        req.user = {
            id: admin._id.toString(),
            name: admin.name,
            email: admin.email,
            role: admin.role,
            permissions: admin.permissions,
        };
        next();
    }
    catch {
        next(new helpers_1.AppError('Not authorized, token failed', 401));
    }
};
exports.protect = protect;
const authorize = (...permissions) => {
    return (req, _res, next) => {
        if (!req.user) {
            return next(new helpers_1.AppError('Not authorized', 401));
        }
        const hasPermission = permissions.some((p) => req.user.permissions.includes(p));
        if (!hasPermission) {
            return next(new helpers_1.AppError('Forbidden: insufficient permissions', 403));
        }
        next();
    };
};
exports.authorize = authorize;
const protectEmployee = async (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return next(new helpers_1.AppError('Not authorized, no token', 401));
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET);
        if (decoded.role !== 'EMPLOYEE') {
            return next(new helpers_1.AppError('Forbidden: employee portal requires employee credentials', 403));
        }
        const employee = await Employee_1.default.findById(decoded.id).select('-password');
        if (!employee) {
            return next(new helpers_1.AppError('Employee account not found', 401));
        }
        if (employee.status === 'Banned') {
            return next(new helpers_1.AppError('Your account has been suspended/banned by Admin', 403));
        }
        if (decoded.sessionId) {
            const session = await EmployeeSession_1.default.findById(decoded.sessionId);
            if (!session || session.status === 'ended') {
                return next(new helpers_1.AppError('Session expired or logged out. Please login again.', 401));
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
    }
    catch {
        next(new helpers_1.AppError('Not authorized, token failed', 401));
    }
};
exports.protectEmployee = protectEmployee;
const authorizeEmployee = (...modules) => {
    return (req, _res, next) => {
        if (!req.employee) {
            return next(new helpers_1.AppError('Not authorized', 401));
        }
        const hasPermission = modules.some((m) => req.employee.permissions.includes(m));
        if (!hasPermission) {
            return next(new helpers_1.AppError('Forbidden: module permission required', 403));
        }
        next();
    };
};
exports.authorizeEmployee = authorizeEmployee;
