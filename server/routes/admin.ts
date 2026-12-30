import { Router } from 'express';
import { z } from 'zod';
import { db, getDbMode, getDbStatusLabel } from '../services/db.ts';
import { isCloudinaryConfigured, isGeminiConfigured } from '../config/env.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import type {
  CategoryDoc,
  FeedbackDoc,
  OrderDoc,
  ProductDoc,
  SellerApprovalStatus,
  SellerDoc,
  UserDoc,
} from '../services/types.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('admin'));

adminRouter.get('/analytics', async (_req, res) => {
  try {
    const [users, sellers, products, orders, feedback] = await Promise.all([
      db.findAll<UserDoc>('users'),
      db.findAll<SellerDoc>('sellers'),
      db.findAll<ProductDoc>('products'),
      db.findAll<OrderDoc>('orders'),
      db.findAll<FeedbackDoc>('feedback'),
    ]);

    const statusDistribution: Record<string, number> = {
      Pending: 0,
      Confirmed: 0,
      Processing: 0,
      'Shipped / Ready for Pickup': 0,
      Delivered: 0,
      Cancelled: 0,
    };
    let grossRevenue = 0;
    for (const o of orders) {
      statusDistribution[o.overallStatus] = (statusDistribution[o.overallStatus] || 0) + 1;
      if (o.overallStatus !== 'Cancelled') {
        grossRevenue += o.total;
      }
    }

    const recentActivity = [
      ...orders.slice(-5).map((o) => ({
        id: `ord-${o._id}`,
        type: 'order',
        summary: `Order ${o.orderNumber} placed (${o.overallStatus}) — ₹${o.total.toLocaleString('en-IN')}`,
        timestamp: o.createdAt,
      })),
      ...sellers.slice(-4).map((s) => ({
        id: `sel-${s._id}`,
        type: 'seller',
        summary: `${s.businessName} (${s.city}) — ${s.approvalStatus}`,
        timestamp: s.createdAt,
      })),
      ...feedback.slice(-4).map((f) => ({
        id: `fb-${f._id}`,
        type: 'feedback',
        summary: `Feedback: ${f.subject} (${f.status})`,
        timestamp: f.createdAt,
      })),
    ]
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 10);

    res.json({
      success: true,
      stats: {
        totalCustomers: users.filter((u) => u.role === 'customer').length,
        totalSellers: sellers.length,
        approvedSellers: sellers.filter((s) => s.approvalStatus === 'approved').length,
        pendingSellerApprovals: sellers.filter((s) => s.approvalStatus === 'pending').length,
        totalProducts: products.length,
        totalOrders: orders.length,
        totalFeedback: feedback.length,
        pendingFeedback: feedback.filter((f) => f.status === 'Pending').length,
        grossRevenue: Math.round(grossRevenue * 100) / 100,
      },
      orderStatusDistribution: statusDistribution,
      recentActivity,
      integrations: {
        databaseMode: getDbMode(),
        databaseLabel: getDbStatusLabel(),
        geminiConfigured: isGeminiConfigured(),
        cloudinaryConfigured: isCloudinaryConfigured(),
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load dashboard analytics.' });
  }
});

adminRouter.get('/users', async (_req, res) => {
  try {
    const users = await db.findAll<UserDoc>('users');
    const safe = users
      .map((u) => ({
        _id: u._id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, users: safe });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load users.' });
  }
});

adminRouter.put('/users/:id/status', async (req, res) => {
  try {
    const schema = z.object({ isActive: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'isActive boolean required.' });
      return;
    }
    if (req.params.id === req.user!._id && !parsed.data.isActive) {
      res.status(400).json({ success: false, message: 'You cannot deactivate your own admin account.' });
      return;
    }
    const updated = await db.updateById<UserDoc>('users', req.params.id, {
      isActive: parsed.data.isActive,
    });
    if (!updated) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }
    res.json({
      success: true,
      user: {
        _id: updated._id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        isActive: updated.isActive,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update user status.' });
  }
});

adminRouter.get('/sellers', async (_req, res) => {
  try {
    const [sellers, products] = await Promise.all([
      db.findAll<SellerDoc>('sellers'),
      db.findAll<ProductDoc>('products'),
    ]);
    const counts = new Map<string, number>();
    for (const p of products) counts.set(p.sellerId, (counts.get(p.sellerId) || 0) + 1);
    const enriched = sellers
      .map((s) => ({ ...s, productCount: counts.get(s._id) || 0 }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, sellers: enriched });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load sellers.' });
  }
});

adminRouter.put('/sellers/:id/status', async (req, res) => {
  try {
    const schema = z.object({
      approvalStatus: z.enum(['pending', 'approved', 'rejected', 'suspended'] as [
        SellerApprovalStatus,
        ...SellerApprovalStatus[],
      ]),
      rejectionReason: z.string().trim().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid approval status.' });
      return;
    }
    const updated = await db.updateById<SellerDoc>('sellers', req.params.id, {
      approvalStatus: parsed.data.approvalStatus,
      rejectionReason: parsed.data.rejectionReason,
    });
    if (!updated) {
      res.status(404).json({ success: false, message: 'Seller not found.' });
      return;
    }
    await db.insert('notifications', {
      userId: updated.userId,
      title: `Seller application ${parsed.data.approvalStatus}`,
      message:
        parsed.data.approvalStatus === 'approved'
          ? `Congratulations! ${updated.businessName} is now live on LocalLoop.`
          : parsed.data.rejectionReason || `Your storefront status is now ${parsed.data.approvalStatus}.`,
      type: 'seller',
      link: '/seller',
      isRead: false,
    });
    res.json({ success: true, seller: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update seller status.' });
  }
});

adminRouter.get('/products', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const [products, sellers, categories] = await Promise.all([
      db.findAll<ProductDoc>('products'),
      db.findAll<SellerDoc>('sellers'),
      db.findAll<CategoryDoc>('categories'),
    ]);
    const sMap = new Map(sellers.map((s) => [s._id, s]));
    const cMap = new Map(categories.map((c) => [c._id, c]));
    let list = products.map((p) => ({
      ...p,
      sellerName: sMap.get(p.sellerId)?.businessName || 'Unknown Seller',
      categoryName: cMap.get(p.categoryId)?.name || 'Uncategorized',
    }));
    if (category && category !== 'all') {
      list = list.filter((p) => p.categoryId === category);
    }
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sellerName.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, products: list });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load products.' });
  }
});

adminRouter.get('/orders', async (_req, res) => {
  try {
    const orders = await db.findAll<OrderDoc>('orders');
    orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, orders });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load orders.' });
  }
});

adminRouter.post('/announcements', async (req, res) => {
  try {
    const schema = z.object({
      title: z.string().trim().min(3).max(120),
      message: z.string().trim().min(5).max(500),
      audience: z.enum(['all', 'customers', 'sellers']).default('all'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Please provide a valid title and message.' });
      return;
    }
    const users = await db.findAll<UserDoc>('users', (u) => {
      if (!u.isActive) return false;
      if (parsed.data.audience === 'customers') return u.role === 'customer';
      if (parsed.data.audience === 'sellers') return u.role === 'seller';
      return true;
    });
    for (const u of users) {
      await db.insert('notifications', {
        userId: u._id,
        title: parsed.data.title,
        message: parsed.data.message,
        type: 'announcement',
        link: '/',
        isRead: false,
      });
    }
    res.status(201).json({ success: true, sentCount: users.length });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to send announcement.' });
  }
});
