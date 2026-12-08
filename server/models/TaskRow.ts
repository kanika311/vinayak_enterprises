import mongoose, { Document, Schema } from 'mongoose';
import { TASK_ROW_STATUSES } from '../constants';

export interface ITaskRemark {
  text: string;
  byId: string;
  byName: string;
  byRole: 'ADMIN' | 'EMPLOYEE' | 'SYSTEM';
  at: Date;
}

export interface ITaskRow extends Document {
  batch: mongoose.Types.ObjectId;
  assignedTo: mongoose.Types.ObjectId;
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
  status: (typeof TASK_ROW_STATUSES)[number];
  isCompleted: boolean;
  latestRemark: string;
  remarks: ITaskRemark[];
  followUpDate?: string;
  followUpTime?: string;
  convertedTo?: {
    module: string;
    recordId: string;
    convertedAt: Date;
    convertedByName: string;
  };
  transferredFrom?: {
    employeeId: mongoose.Types.ObjectId;
    employeeName: string;
    batchId: mongoose.Types.ObjectId;
    at: Date;
    note?: string;
  };
  completedAt?: Date;
}

const taskRowSchema = new Schema<ITaskRow>(
  {
    batch: { type: Schema.Types.ObjectId, ref: 'TaskBatch', required: true, index: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    srNo: { type: Number, default: 1, index: true },
    name: { type: String, required: true, trim: true, index: true },
    phone: { type: String, trim: true, index: true },
    whatsapp: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    gender: { type: String, trim: true },
    concern: { type: String, trim: true },
    rawData: { type: Schema.Types.Mixed },
    status: {
      type: String,
      enum: TASK_ROW_STATUSES,
      default: 'New Lead',
      index: true,
    },
    isCompleted: { type: Boolean, default: false, index: true },
    latestRemark: { type: String, default: '' },
    remarks: [
      {
        text: { type: String, required: true },
        byId: { type: String, required: true },
        byName: { type: String, required: true },
        byRole: { type: String, enum: ['ADMIN', 'EMPLOYEE', 'SYSTEM'], required: true },
        at: { type: Date, default: Date.now },
      },
    ],
    followUpDate: { type: String, index: true },
    followUpTime: String,
    convertedTo: {
      module: String,
      recordId: String,
      convertedAt: Date,
      convertedByName: String,
    },
    transferredFrom: {
      employeeId: { type: Schema.Types.ObjectId, ref: 'Employee' },
      employeeName: String,
      batchId: { type: Schema.Types.ObjectId, ref: 'TaskBatch' },
      at: Date,
      note: String,
    },
    completedAt: Date,
  },
  { timestamps: true }
);

taskRowSchema.index({ batch: 1, srNo: 1 });
taskRowSchema.index({ assignedTo: 1, status: 1 });
taskRowSchema.index({ assignedTo: 1, followUpDate: 1 });
taskRowSchema.index({ assignedTo: 1, isCompleted: 1 });

export default (mongoose.models.TaskRow as mongoose.Model<ITaskRow>) ||
  mongoose.model<ITaskRow>('TaskRow', taskRowSchema);
