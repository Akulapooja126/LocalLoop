import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../services/db.ts';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth.ts';
import type { AddressDoc, SellerDoc, UserDoc } from '../services/types.ts';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(6).max(100),
  phone: z.string().trim().max(30).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const setupAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(8).max(100),
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional().default(''),
});

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(30),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().max(80).optional().default(''),
  pincode: z.string().trim().min(4).max(16),
  isDefault: z.boolean().optional().default(false),
});

function sanitizeUser(u: UserDoc) {
  return {
    _id: u._id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

authRouter.get('/setup-status', async (_req, res) => {
  try {
    const adminCount = await db.count<UserDoc>('users', (u) => u.role === 'admin');
    res.json({ success: true, adminExists: adminCount > 0 });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to check admin setup status.' });
  }
});

authRouter.post('/setup-admin', async (req, res) => {
  try {
    const existingAdminCount = await db.count<UserDoc>('users', (u) => u.role === 'admin');
    if (existingAdminCount > 0) {
      res.status(409).json({
        success: false,
        message: 'An administrator account has already been configured.',
      });
      return;
    }
    const parsed = setupAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Please provide a valid name, email, and password (at least 8 characters).',
      });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const existingEmail = await db.findOne<UserDoc>('users', (u) => u.email.toLowerCase() === email);
    if (existingEmail) {
      res.status(409).json({ success: false, message: 'That email is already registered.' });
      return;
    }
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const admin = await db.insert<UserDoc>('users', {
      name: parsed.data.name,
      email,
      passwordHash,
      phone: '',
      role: 'admin',
      isActive: true,
    });
    const token = signSessionToken(admin);
    setSessionCookie(res, token);
    res.status(201).json({ success: true, token, user: sanitizeUser(admin) });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to initialize administrator account.' });
  }
});

authRouter.post('/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Invalid registration details. Ensure email is valid and password is at least 6 characters.',
        errors: parsed.error.flatten(),
      });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const existing = await db.findOne<UserDoc>('users', (u) => u.email.toLowerCase() === email);
    if (existing) {
      res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      return;
    }
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await db.insert<UserDoc>('users', {
      name: parsed.data.name,
      email,
      passwordHash,
      phone: parsed.data.phone,
      role: 'customer',
      isActive: true,
    });
    const token = signSessionToken(user);
    setSessionCookie(res, token);
    res.status(201).json({
      success: true,
      token,
      user: sanitizeUser(user),
    });
  } catch {
    res.status(500).json({ success: false, message: 'Could not register account. Please try again.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Please enter a valid email and password.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const user = await db.findOne<UserDoc>('users', (u) => u.email.toLowerCase() === email);
    if (!user) {
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }
    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({
        success: false,
        message: 'Your account has been deactivated by an administrator.',
      });
      return;
    }
    const seller =
      user.role === 'seller'
        ? await db.findOne<SellerDoc>('sellers', (s) => s.userId === user._id)
        : null;
    const token = signSessionToken(user);
    setSessionCookie(res, token);
    res.json({
      success: true,
      token,
      user: sanitizeUser(user),
      seller,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Login failed due to a server error.' });
  }
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ success: true, message: 'Signed out successfully.' });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const seller =
      req.user!.role === 'seller'
        ? await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id)
        : null;
    const unreadNotifications = await db.count<any>(
      'notifications',
      (n) => n.userId === req.user!._id && !n.isRead
    );
    res.json({
      success: true,
      user: req.user,
      seller,
      unreadNotifications,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load profile.' });
  }
});

authRouter.put('/profile', requireAuth, async (req, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Please enter a valid name and phone number.' });
      return;
    }
    const updated = await db.updateById<UserDoc>('users', req.user!._id, {
      name: parsed.data.name,
      phone: parsed.data.phone,
    });
    if (!updated) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }
    res.json({ success: true, user: sanitizeUser(updated) });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update profile.' });
  }
});

authRouter.get('/addresses', requireAuth, async (req, res) => {
  try {
    const addresses = await db.findAll<AddressDoc>('addresses', (a) => a.userId === req.user!._id);
    addresses.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
    res.json({ success: true, addresses });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load addresses.' });
  }
});

authRouter.post('/addresses', requireAuth, async (req, res) => {
  try {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Please complete all required address fields.' });
      return;
    }
    if (parsed.data.isDefault) {
      const current = await db.findAll<AddressDoc>('addresses', (a) => a.userId === req.user!._id);
      for (const addr of current) {
        if (addr.isDefault) await db.updateById('addresses', addr._id, { isDefault: false });
      }
    }
    const address = await db.insert<AddressDoc>('addresses', {
      userId: req.user!._id,
      ...parsed.data,
    });
    res.status(201).json({ success: true, address });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to save address.' });
  }
});

authRouter.put('/addresses/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findById<AddressDoc>('addresses', req.params.id);
    if (!existing || existing.userId !== req.user!._id) {
      res.status(404).json({ success: false, message: 'Address not found.' });
      return;
    }
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid address details.' });
      return;
    }
    if (parsed.data.isDefault) {
      const all = await db.findAll<AddressDoc>('addresses', (a) => a.userId === req.user!._id);
      for (const addr of all) {
        if (addr._id !== existing._id && addr.isDefault) {
          await db.updateById('addresses', addr._id, { isDefault: false });
        }
      }
    }
    const updated = await db.updateById<AddressDoc>('addresses', existing._id, parsed.data);
    res.json({ success: true, address: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update address.' });
  }
});

authRouter.delete('/addresses/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findById<AddressDoc>('addresses', req.params.id);
    if (!existing || existing.userId !== req.user!._id) {
      res.status(404).json({ success: false, message: 'Address not found.' });
      return;
    }
    await db.deleteById('addresses', existing._id);
    res.json({ success: true, message: 'Address deleted.' });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to delete address.' });
  }
});
