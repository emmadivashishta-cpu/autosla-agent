import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

export function signUserToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

export function verifyUserToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Empty token.' });
  }

  let payload;
  try {
    payload = verifyUserToken(token);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }

  const tokenUser = {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  };

  // Sync live role & existence from DB when connected so Admin role updates apply immediately.
  if (mongoose.connection.readyState === 1 && mongoose.isValidObjectId(payload.sub)) {
    return User.findById(payload.sub)
      .select('_id email name role')
      .lean()
      .then((dbUser) => {
        if (!dbUser) {
          return res.status(401).json({ error: 'Account no longer exists. Please sign in again.' });
        }
        req.user = {
          id: String(dbUser._id),
          email: dbUser.email,
          name: dbUser.name,
          role: dbUser.role,
        };
        return next();
      })
      .catch(next);
  }

  req.user = tokenUser;
  return next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden: requires role [${allowedRoles.join(', ')}], current role is '${req.user.role}'.`,
      });
    }
    return next();
  };
}
