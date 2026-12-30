import { Router } from 'express';
import { z } from 'zod';
import { db } from '../services/db.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import { sanitizeImageUrl } from '../utils/geo.ts';
import type { FeedbackCategory, FeedbackDoc, FeedbackStatus } from '../services/types.ts';

export const feedbackRouter = Router();
export const adminFeedbackRouter = Router();

const CATEGORIES: FeedbackCategory[] = [
  'Website issue',
  'Product issue',
  'Seller issue',
  'Order issue',
  'Payment issue',
  'Feature request',
  'General feedback',
];

const STATUSES: FeedbackStatus[] = ['Pending', 'In Review', 'Resolved', 'Rejected'];

const createFeedbackSchema = z.object({
  category: z.enum(CATEGORIES as [FeedbackCategory, ...FeedbackCategory[]]),
  rating: z.coerce.number().int().min(1).max(5),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(8).max(3000),
  attachmentUrl: z.string().optional().default(''),
});

const adminUpdateSchema = z.object({
  status: z.enum(STATUSES as [FeedbackStatus, ...FeedbackStatus[]]).optional(),
  adminResponse: z.string().trim().max(2000).optional(),
});

feedbackRouter.post('/', requireAuth, async (req, res) => {
  try {
    const parsed = createFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Please complete category, rating, subject, and message.',
      });
      return;
    }
    const item = await db.insert<FeedbackDoc>('feedback', {
      userId: req.user!._id,
      userName: req.user!.name,
      userEmail: req.user!.email,
      category: parsed.data.category,
      rating: parsed.data.rating,
      subject: parsed.data.subject,
      message: parsed.data.message,
      attachmentUrl: sanitizeImageUrl(parsed.data.attachmentUrl),
      status: 'Pending',
      adminResponse: '',
    });
    res.status(201).json({ success: true, feedback: item });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to submit feedback.' });
  }
});

feedbackRouter.get('/my', requireAuth, async (req, res) => {
  try {
    const items = await db.findAll<FeedbackDoc>('feedback', (f) => f.userId === req.user!._id);
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, feedback: items });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load your feedback history.' });
  }
});

feedbackRouter.get('/:id', requireAuth, async (req, res) => {
  try {
    const item = await db.findById<FeedbackDoc>('feedback', req.params.id);
    if (!item) {
      res.status(404).json({ success: false, message: 'Feedback entry not found.' });
      return;
    }
    if (item.userId !== req.user!._id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, message: 'Access denied.' });
      return;
    }
    res.json({ success: true, feedback: item });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load feedback entry.' });
  }
});

feedbackRouter.put('/:id', requireAuth, async (req, res) => {
  try {
    const item = await db.findById<FeedbackDoc>('feedback', req.params.id);
    if (!item) {
      res.status(404).json({ success: false, message: 'Feedback entry not found.' });
      return;
    }
    if (item.userId !== req.user!._id) {
      res.status(403).json({ success: false, message: 'You can only edit your own feedback.' });
      return;
    }
    const parsed = createFeedbackSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid feedback update.' });
      return;
    }
    const updated = await db.updateById<FeedbackDoc>('feedback', item._id, {
      ...parsed.data,
      ...(parsed.data.attachmentUrl !== undefined
        ? { attachmentUrl: sanitizeImageUrl(parsed.data.attachmentUrl) }
        : {}),
    });
    res.json({ success: true, feedback: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update feedback.' });
  }
});

// Admin feedback endpoints
adminFeedbackRouter.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    let items = await db.findAll<FeedbackDoc>('feedback');
    if (status && status !== 'all') items = items.filter((f) => f.status === status);
    if (category && category !== 'all') items = items.filter((f) => f.category === category);
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, feedback: items });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load feedback entries.' });
  }
});

adminFeedbackRouter.put('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const item = await db.findById<FeedbackDoc>('feedback', req.params.id);
    if (!item) {
      res.status(404).json({ success: false, message: 'Feedback entry not found.' });
      return;
    }
    const parsed = adminUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid status update.' });
      return;
    }
    const patch: Partial<FeedbackDoc> = {};
    if (parsed.data.status) patch.status = parsed.data.status;
    if (parsed.data.adminResponse !== undefined) {
      patch.adminResponse = parsed.data.adminResponse;
      patch.respondedAt = new Date().toISOString();
    }
    const updated = await db.updateById<FeedbackDoc>('feedback', item._id, patch);

    if (parsed.data.status || parsed.data.adminResponse) {
      await db.insert('notifications', {
        userId: item.userId,
        title: `Feedback updated: ${item.subject}`,
        message: parsed.data.adminResponse
          ? `Admin responded: ${parsed.data.adminResponse.slice(0, 120)}`
          : `Status changed to ${parsed.data.status}.`,
        type: 'feedback',
        link: '/dashboard',
        isRead: false,
      });
    }
    res.json({ success: true, feedback: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update feedback.' });
  }
});

adminFeedbackRouter.post('/:id/respond', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const item = await db.findById<FeedbackDoc>('feedback', req.params.id);
    if (!item) {
      res.status(404).json({ success: false, message: 'Feedback entry not found.' });
      return;
    }
    const schema = z.object({
      adminResponse: z.string().trim().min(2).max(2000),
      status: z.enum(STATUSES as [FeedbackStatus, ...FeedbackStatus[]]).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Please enter a response message.' });
      return;
    }
    const updated = await db.updateById<FeedbackDoc>('feedback', item._id, {
      adminResponse: parsed.data.adminResponse,
      status: parsed.data.status || 'Resolved',
      respondedAt: new Date().toISOString(),
    });

    await db.insert('notifications', {
      userId: item.userId,
      title: `Response to "${item.subject}"`,
      message: parsed.data.adminResponse.slice(0, 140),
      type: 'feedback',
      link: '/dashboard',
      isRead: false,
    });
    res.json({ success: true, feedback: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to send response.' });
  }
});

adminFeedbackRouter.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const removed = await db.deleteById('feedback', req.params.id);
    if (!removed) {
      res.status(404).json({ success: false, message: 'Feedback entry not found.' });
      return;
    }
    res.json({ success: true, message: 'Feedback entry removed.' });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to delete feedback entry.' });
  }
});
