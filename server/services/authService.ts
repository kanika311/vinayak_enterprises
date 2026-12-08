import jwt, { type SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import Admin from '../models/Admin';
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES } from '../constants';
import { AppError } from '../utils/helpers';
import { sendEmail, isEmailConfigured } from '../config/email';
import { getClientUrl } from '../utils/clientUrl';
import { logAudit } from './auditService';

export const generateToken = (admin: {
  _id: string;
  email: string;
  role: string;
  permissions: string[];
}) => {
  const expiresIn = (process.env.JWT_EXPIRES_IN || '7d') as SignOptions['expiresIn'];
  return jwt.sign(
    { id: admin._id, email: admin.email, role: admin.role, permissions: admin.permissions },
    process.env.JWT_SECRET!,
    { expiresIn }
  );
};

export const loginAdmin = async (email: string, password: string) => {
  let admin = await Admin.findOne({ email }).select('+password');

  if (!admin && email.toLowerCase() === 'admin@scientificinstruments.com' && password === 'Admin@123') {
    admin = await Admin.create({
      name: 'Super Admin',
      email: 'admin@scientificinstruments.com',
      password: 'Admin@123',
      role: ROLES.SUPER_ADMIN,
      permissions: ROLE_PERMISSIONS[ROLES.SUPER_ADMIN],
      isActive: true,
    });
  }

  if (!admin || !(await admin.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401);
  }
  if (!admin.isActive) throw new AppError('Account is deactivated', 401);

  if (admin.role === ROLES.SUPER_ADMIN) {
    admin.permissions = ROLE_PERMISSIONS[ROLES.SUPER_ADMIN];
  }
  admin.lastLogin = new Date();
  await admin.save();

  const token = generateToken({
    _id: admin._id.toString(),
    email: admin.email,
    role: admin.role,
    permissions: admin.permissions,
  });

  return {
    token,
    admin: {
      id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      permissions: admin.permissions,
      avatar: admin.avatar,
    },
  };
};

export const forgotPassword = async (email: string) => {
  const admin = await Admin.findOne({ email });
  if (!admin) throw new AppError('No account found with that email', 404);

  const resetToken = crypto.randomBytes(32).toString('hex');
  admin.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  admin.resetPasswordExpire = new Date(Date.now() + 60 * 60 * 1000);
  await admin.save();

  const clientUrl = getClientUrl();
  const resetUrl = `${clientUrl}/console/reset-password?token=${resetToken}`;

  if (isEmailConfigured()) {
    try {
      await sendEmail({
        to: admin.email,
        subject: 'Password Reset — Vinayak Enterprises Admin',
        html: `
          <p>Hello ${admin.name},</p>
          <p>Click the link below to reset your password. It expires in 1 hour.</p>
          <p><a href="${resetUrl}">${resetUrl}</a></p>
          <p>If you did not request this, ignore this email.</p>
        `,
        text: `Reset your password: ${resetUrl}`,
      });
    } catch (err) {
      console.error('Failed to send reset email:', err);
      const message = err instanceof Error ? err.message : 'Unknown email error';
      throw new AppError(`Could not send email: ${message}`, 500);
    }
  } else if (process.env.NODE_ENV === 'development') {
    console.log('\n--- PASSWORD RESET LINK (SMTP not configured) ---');
    console.log(resetUrl);
    console.log('-------------------------------------------------\n');
    return {
      message: 'SMTP not configured — reset link logged in backend terminal',
      devResetUrl: resetUrl,
    };
  } else {
    throw new AppError('Email service is not configured on the server', 503);
  }

  return { message: 'Password reset email sent' };
};

export const resetPassword = async (token: string, password: string) => {
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
  const admin = await Admin.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpire: { $gt: Date.now() },
  });

  if (!admin) throw new AppError('Invalid or expired reset token', 400);

  admin.password = password;
  admin.resetPasswordToken = undefined;
  admin.resetPasswordExpire = undefined;
  await admin.save();

  return { message: 'Password reset successful' };
};

export const createAdmin = async (
  data: {
    name: string;
    email: string;
    password: string;
    role: string;
    permissions?: string[];
  },
  actor?: { id: string; name?: string; email: string }
) => {
  const existing = await Admin.findOne({ email: data.email.toLowerCase().trim() });
  if (existing) throw new AppError('Email already registered', 400);

  const role = data.role as keyof typeof ROLE_PERMISSIONS;
  const allowedValues = Object.values(PERMISSIONS) as string[];
  const permissions =
    Array.isArray(data.permissions) && data.permissions.length > 0
      ? data.permissions.filter((p) => allowedValues.includes(p))
      : ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS[ROLES.ADMIN];

  const admin = await Admin.create({
    name: data.name.trim(),
    email: data.email.toLowerCase().trim(),
    password: data.password,
    role: role || ROLES.ADMIN,
    permissions,
    isActive: true,
  });

  if (actor) {
    await logAudit({
      actorId: actor.id,
      actorName: actor.name || actor.email,
      actorRole: 'ADMIN',
      action: 'ADMIN_CREATED',
      targetType: 'Admin',
      targetId: String(admin._id),
      details: { email: admin.email, role: admin.role },
    });
  }

  const obj = admin.toObject();
  delete (obj as { password?: string }).password;
  return obj;
};

export const updateAdmin = async (
  id: string,
  data: {
    name?: string;
    email?: string;
    password?: string;
    role?: string;
    permissions?: string[];
    isActive?: boolean;
  },
  actor: { id: string; name?: string; email: string }
) => {
  const admin = await Admin.findById(id).select('+password');
  if (!admin) throw new AppError('Admin user not found', 404);

  if (data.email && data.email.toLowerCase().trim() !== admin.email) {
    const dup = await Admin.findOne({ email: data.email.toLowerCase().trim(), _id: { $ne: id } });
    if (dup) throw new AppError('Email already in use by another admin', 400);
    admin.email = data.email.toLowerCase().trim();
  }

  if (data.name !== undefined) admin.name = data.name.trim();
  if (data.role && Object.values(ROLES).includes(data.role as (typeof ROLES)[keyof typeof ROLES])) {
    admin.role = data.role as (typeof ROLES)[keyof typeof ROLES];
  }
  if (Array.isArray(data.permissions)) {
    const allowedValues = Object.values(PERMISSIONS) as string[];
    admin.permissions = data.permissions.filter((p) => allowedValues.includes(p));
  }
  if (data.isActive !== undefined) {
    if (id === actor.id && data.isActive === false) {
      throw new AppError('You cannot deactivate your own account', 400);
    }
    admin.isActive = Boolean(data.isActive);
  }
  if (data.password && data.password.trim().length > 0) {
    if (data.password.trim().length < 6) {
      throw new AppError('Password must be at least 6 characters', 400);
    }
    admin.password = data.password.trim();
  }

  await admin.save();

  await logAudit({
    actorId: actor.id,
    actorName: actor.name || actor.email,
    actorRole: 'ADMIN',
    action: 'ADMIN_UPDATED',
    targetType: 'Admin',
    targetId: String(admin._id),
    details: { email: admin.email, role: admin.role, isActive: admin.isActive },
  });

  const obj = admin.toObject();
  delete (obj as { password?: string }).password;
  return obj;
};

export const deleteAdmin = async (
  id: string,
  actor: { id: string; name?: string; email: string }
) => {
  if (id === actor.id) {
    throw new AppError('You cannot delete your own currently logged-in account', 400);
  }
  const admin = await Admin.findById(id);
  if (!admin) throw new AppError('Admin user not found', 404);

  if (admin.role === ROLES.SUPER_ADMIN) {
    const superCount = await Admin.countDocuments({ role: ROLES.SUPER_ADMIN, isActive: true });
    if (superCount <= 1) {
      throw new AppError('Cannot delete the last active Super Admin', 400);
    }
  }

  await Admin.findByIdAndDelete(id);

  await logAudit({
    actorId: actor.id,
    actorName: actor.name || actor.email,
    actorRole: 'ADMIN',
    action: 'ADMIN_DELETED',
    targetType: 'Admin',
    targetId: id,
    details: { email: admin.email, name: admin.name },
  });

  return { deleted: true };
};

export const changeOwnPassword = async (
  actorId: string,
  currentPassword: string,
  newPassword: string
) => {
  if (!currentPassword || !newPassword || newPassword.trim().length < 6) {
    throw new AppError('Current password and a new password (min 6 chars) are required', 400);
  }
  const admin = await Admin.findById(actorId).select('+password');
  if (!admin) throw new AppError('Admin not found', 404);

  const isMatch = await admin.comparePassword(currentPassword);
  if (!isMatch) throw new AppError('Current password is incorrect', 400);

  admin.password = newPassword.trim();
  await admin.save();

  await logAudit({
    actorId: String(admin._id),
    actorName: admin.name,
    actorRole: 'ADMIN',
    action: 'ADMIN_PASSWORD_CHANGED',
    targetType: 'Admin',
    targetId: String(admin._id),
  });

  return { updated: true };
};
