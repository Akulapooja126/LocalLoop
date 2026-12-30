import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { db } from '../services/db.ts';
import type { UserDoc, UserRole } from '../services/types.ts';

export const SESSION_COOKIE_NAME = 'localloop_session';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      authSource?: 'bearer' | 'cookie';
    }
  }
}

export function signSessionToken(user: { _id: string; role: UserRole; email: string }): string {
  return jwt.sign({ sub: user._id, role: user.role, email: user.email }, env.jwtSecret, {
    expiresIn: '7d',
  });
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

function extractToken(req: Request): { token: string | null; source?: 'bearer' | 'cookie' } {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], source: 'cookie' };
  }
  return { token: null };
}

function checkCookieCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return true;
  if (req.headers['x-requested-with'] === 'LocalLoop') return true;
  const origin = req.headers.origin;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const { token, source } = extractToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    const payload = jwt.verify(token, env.jwtSecret) as { sub?: string };
    if (!payload.sub) {
      next();
      return;
    }
    const user = await db.findById<UserDoc>('users', payload.sub);
    if (user && user.isActive) {
      req.user = {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
      };
      req.authSource = source;
    }
  } catch {
    // Ignore invalid/expired token for optional auth
  }
  next();
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const { token, source } = extractToken(req);
  if (!token) {
    res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
    return;
  }
  if (source === 'cookie' && !checkCookieCsrf(req)) {
    res.status(403).json({ success: false, message: 'Invalid request origin.' });
    return;
  }
  try {
    const payload = jwt.verify(token, env.jwtSecret) as { sub?: string };
    if (!payload.sub) {
      res.status(401).json({ success: false, message: 'Invalid session token.' });
      return;
    }
    const user = await db.findById<UserDoc>('users', payload.sub);
    if (!user) {
      res.status(401).json({ success: false, message: 'Account no longer exists.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({
        success: false,
        message: 'This account has been deactivated. Contact marketplace support.',
      });
      return;
    }
    req.user = {
      _id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
    };
    req.authSource = source;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action.',
      });
      return;
    }
    next();
  };
}
