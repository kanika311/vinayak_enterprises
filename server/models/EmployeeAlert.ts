import mongoose, { Document, Schema } from 'mongoose';

export interface IEmployeeAlertRecipient {
  employee: mongoose.Types.ObjectId;
  readAt?: Date;
  acknowledgedAt?: Date;
}

export interface IEmployeeAlert extends Document {
  title: string;
  message: string;
  type: 'broadcast' | 'direct' | 'task_assigned' | 'task_transfer' | 'followup_reminder';
  priority: 'normal' | 'high' | 'urgent';
  requireAck: boolean;
  playSound: boolean;
  targetAll: boolean;
  recipients: IEmployeeAlertRecipient[];
  createdBy?: mongoose.Types.ObjectId;
  createdByName: string;
  link?: string;
}

const employeeAlertSchema = new Schema<IEmployeeAlert>(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['broadcast', 'direct', 'task_assigned', 'task_transfer', 'followup_reminder'],
      default: 'direct',
    },
    priority: {
      type: String,
      enum: ['normal', 'high', 'urgent'],
      default: 'normal',
    },
    requireAck: { type: Boolean, default: true },
    playSound: { type: Boolean, default: true },
    targetAll: { type: Boolean, default: false },
    recipients: [
      {
        employee: { type: Schema.Types.ObjectId, ref: 'Employee', required: true },
        readAt: Date,
        acknowledgedAt: Date,
      },
    ],
    createdBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    createdByName: { type: String, default: 'Admin' },
    link: String,
  },
  { timestamps: true }
);

employeeAlertSchema.index({ 'recipients.employee': 1, createdAt: -1 });

export default (mongoose.models.EmployeeAlert as mongoose.Model<IEmployeeAlert>) ||
  mongoose.model<IEmployeeAlert>('EmployeeAlert', employeeAlertSchema);
