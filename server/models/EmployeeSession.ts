import mongoose, { Document, Schema } from 'mongoose';

export interface IEmployeeBreak {
  startedAt: Date;
  endedAt?: Date;
  reason?: string;
  durationSeconds?: number;
}

export interface IEmployeeSession extends Document {
  employee: mongoose.Types.ObjectId;
  dateIST: string;
  loginAt: Date;
  logoutAt?: Date;
  logoutReason?: 'manual' | 'idle_timeout' | 'admin_revoke' | 'system';
  lastPingAt: Date;
  status: 'active' | 'on_break' | 'ended';
  breaks: IEmployeeBreak[];
  totalBreakSeconds: number;
  activeSeconds: number;
  ipAddress?: string;
  userAgent?: string;
}

const employeeSessionSchema = new Schema<IEmployeeSession>(
  {
    employee: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    dateIST: { type: String, required: true, index: true },
    loginAt: { type: Date, required: true, default: Date.now },
    logoutAt: Date,
    logoutReason: {
      type: String,
      enum: ['manual', 'idle_timeout', 'admin_revoke', 'system'],
    },
    lastPingAt: { type: Date, required: true, default: Date.now },
    status: {
      type: String,
      enum: ['active', 'on_break', 'ended'],
      default: 'active',
      index: true,
    },
    breaks: [
      {
        startedAt: { type: Date, required: true },
        endedAt: Date,
        reason: { type: String, default: 'Break / Meeting' },
        durationSeconds: { type: Number, default: 0 },
      },
    ],
    totalBreakSeconds: { type: Number, default: 0 },
    activeSeconds: { type: Number, default: 0 },
    ipAddress: String,
    userAgent: String,
  },
  { timestamps: true }
);

employeeSessionSchema.index({ employee: 1, dateIST: -1 });
employeeSessionSchema.index({ status: 1, lastPingAt: 1 });

export default (mongoose.models.EmployeeSession as mongoose.Model<IEmployeeSession>) ||
  mongoose.model<IEmployeeSession>('EmployeeSession', employeeSessionSchema);
