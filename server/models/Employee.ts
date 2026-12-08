import mongoose, { Document, Schema } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IEmployee extends Document {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role: 'EMPLOYEE';
  status: 'Active' | 'Banned';
  monthlySalary: number;
  incentiveAmount: number;
  dailyTarget: number;
  idleTimeoutMinutes: number;
  permissions: string[];
  presence: 'online' | 'on_break' | 'offline';
  lastActiveAt?: Date;
  lastLoginAt?: Date;
  lastLogoutAt?: Date;
  currentSessionId?: mongoose.Types.ObjectId;
  avatar?: string;
  createdBy?: mongoose.Types.ObjectId;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

const employeeSchema = new Schema<IEmployee>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['EMPLOYEE'], default: 'EMPLOYEE' },
    status: { type: String, enum: ['Active', 'Banned'], default: 'Active', index: true },
    monthlySalary: { type: Number, default: 0, min: 0 },
    incentiveAmount: { type: Number, default: 0, min: 0 },
    dailyTarget: { type: Number, default: 25, min: 1 },
    idleTimeoutMinutes: { type: Number, default: 30, min: 1, max: 480 },
    permissions: [{ type: String }],
    presence: { type: String, enum: ['online', 'on_break', 'offline'], default: 'offline', index: true },
    lastActiveAt: Date,
    lastLoginAt: Date,
    lastLogoutAt: Date,
    currentSessionId: { type: Schema.Types.ObjectId, ref: 'EmployeeSession' },
    avatar: String,
    createdBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true }
);

employeeSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

employeeSchema.methods.comparePassword = async function (candidatePassword: string) {
  return bcrypt.compare(candidatePassword, this.password);
};

export default (mongoose.models.Employee as mongoose.Model<IEmployee>) ||
  mongoose.model<IEmployee>('Employee', employeeSchema);
