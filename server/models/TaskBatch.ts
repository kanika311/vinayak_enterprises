import mongoose, { Document, Schema } from 'mongoose';

export interface ITaskBatch extends Document {
  title: string;
  description?: string;
  type: 'written' | 'sheet';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate?: Date;
  assignedTo: mongoose.Types.ObjectId;
  assignedBy?: mongoose.Types.ObjectId;
  assignedByName: string;
  sourceFileName?: string;
  whatsappMessage?: string;
  columns: string[];
  rowCount: number;
  doneCount: number;
  status: 'pending' | 'in_progress' | 'submitted' | 'reopened';
  submittedAt?: Date;
  reopenedAt?: Date;
}

const taskBatchSchema = new Schema<ITaskBatch>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    type: { type: String, enum: ['written', 'sheet'], default: 'written' },
    priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
    dueDate: Date,
    assignedTo: { type: Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    assignedByName: { type: String, default: 'Admin' },
    sourceFileName: String,
    whatsappMessage: { type: String, trim: true },
    columns: [{ type: String }],
    rowCount: { type: Number, default: 0 },
    doneCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'submitted', 'reopened'],
      default: 'pending',
      index: true,
    },
    submittedAt: Date,
    reopenedAt: Date,
  },
  { timestamps: true }
);

taskBatchSchema.index({ assignedTo: 1, createdAt: -1 });

export default (mongoose.models.TaskBatch as mongoose.Model<ITaskBatch>) ||
  mongoose.model<ITaskBatch>('TaskBatch', taskBatchSchema);
