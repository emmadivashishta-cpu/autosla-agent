import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { requireAuth, signUserToken } from '../middleware/auth.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const demoLoginSchema = z.object({
  role: z.enum(['employee', 'manager', 'admin']),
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
      return res.status(400).json({ error: 'Invalid credentials format.', details: parsed.error.flatten() });
    }

    const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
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

router.post('/demo-login', async (req, res, next) => {
  try {
    if (!env.ALLOW_DEMO_AUTH) {
      return res.status(403).json({ error: 'Quick Demo Role Switcher is disabled.' });
    }

    const parsed = demoLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Role must be employee, manager, or admin.' });
    }

    const user = await User.findOne({ role: parsed.data.role });
    if (!user) {
      return res.status(404).json({ error: `Demo user for role '${parsed.data.role}' not found.` });
    }

    const token = signUserToken(user);
    return res.json({ token, user: formatUser(user) });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
