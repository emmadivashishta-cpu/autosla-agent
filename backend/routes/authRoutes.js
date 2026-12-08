import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, STRICT_EMAIL_REGEX } from '../models/User.js';
import { requireAuth, signUserToken } from '../middleware/auth.js';

const router = Router();

export const loginSchema = z.object({
  email: z.string().trim().regex(STRICT_EMAIL_REGEX, 'Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().regex(STRICT_EMAIL_REGEX, 'Please enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  role: z.enum(['employee', 'manager']).optional().default('employee'),
});

function formatUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please enter a valid email address and password.',
      });
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const user = await User.findOne({ email: emailNormalized });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signUserToken(user);
    return res.json({ token, user: formatUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid registration details.',
      });
    }

    const emailNormalized = parsed.data.email.toLowerCase();
    const existing = await User.findOne({ email: emailNormalized }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await User.create({
      name: parsed.data.name,
      email: emailNormalized,
      passwordHash,
      role: parsed.data.role,
    });

    const token = signUserToken(user);
    return res.status(201).json({ token, user: formatUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('_id name email role').lean();
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists. Please sign in again.' });
    }
    return res.json({ user: formatUser(user) });
  } catch (err) {
    return next(err);
  }
});

export default router;
