import mongoose from 'mongoose';

export const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [STRICT_EMAIL_REGEX, 'Invalid email format'],
    },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['employee', 'manager', 'admin'],
      required: true,
      default: 'employee',
    },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
