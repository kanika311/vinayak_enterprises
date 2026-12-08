import mongoose, { Document, Schema } from 'mongoose';

export interface IAdminAuditLog extends Document {
  actorId: string;
  actorName: string;
  actorRole: 'ADMIN' | 'EMPLOYEE' | 'SYSTEM';
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

const adminAuditLogSchema = new Schema<IAdminAuditLog>(
  {
    actorId: { type: String, required: true, index: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, enum: ['ADMIN', 'EMPLOYEE', 'SYSTEM'], required: true, index: true },
    action: { type: String, required: true, index: true },
    targetType: String,
    targetId: String,
    details: { type: Schema.Types.Mixed },
    ipAddress: String,
  },
  { timestamps: true }
);

adminAuditLogSchema.index({ createdAt: -1 });

export default (mongoose.models.AdminAuditLog as mongoose.Model<IAdminAuditLog>) ||
  mongoose.model<IAdminAuditLog>('AdminAuditLog', adminAuditLogSchema);
