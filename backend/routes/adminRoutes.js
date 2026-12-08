import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

const updateRoleSchema = z.object({
  role: z.enum(['employee', 'manager', 'admin']),
});

router.use(requireAuth, requireRole('admin'));

router.get('/users', async (req, res, next) => {
  try {
    const users = await User.find({}, '_id name email role createdAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json({
      users: users.map((u) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/role', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid user ID format.' });
    }

    const parsed = updateRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Role must be employee, manager, or admin.' });
    }

    if (String(req.params.id) === String(req.user.id) && parsed.data.role !== 'admin') {
      return res.status(400).json({ error: 'You cannot demote your own active admin session.' });
    }

    const updated = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { role: parsed.data.role } },
      { new: true, select: '_id name email role createdAt' }
    ).lean();

    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({
      user: {
        id: String(updated._id),
        name: updated.name,
        email: updated.email,
        role: updated.role,
        createdAt: updated.createdAt,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
