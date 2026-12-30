import { Router } from 'express';
import { db } from '../services/db.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { NotificationDoc } from '../services/types.ts';

export const notificationsRouter = Router();

notificationsRouter.get('/', requireAuth, async (req, res) => {
  try {
    const items = await db.findAll<NotificationDoc>(
      'notifications',
      (n) => n.userId === req.user!._id
    );
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const unreadCount = items.filter((n) => !n.isRead).length;
    res.json({ success: true, notifications: items, unreadCount });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load notifications.' });
  }
});

notificationsRouter.put('/read-all', requireAuth, async (req, res) => {
  try {
    const items = await db.findAll<NotificationDoc>(
      'notifications',
      (n) => n.userId === req.user!._id && !n.isRead
    );
    for (const item of items) {
      await db.updateById<NotificationDoc>('notifications', item._id, { isRead: true });
    }
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to mark notifications read.' });
  }
});

notificationsRouter.put('/:id/read', requireAuth, async (req, res) => {
  try {
    const item = await db.findById<NotificationDoc>('notifications', req.params.id);
    if (!item || item.userId !== req.user!._id) {
      res.status(404).json({ success: false, message: 'Notification not found.' });
      return;
    }
    const updated = await db.updateById<NotificationDoc>('notifications', item._id, { isRead: true });
    res.json({ success: true, notification: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update notification.' });
  }
});
