import { Router } from 'express';
import { z } from 'zod';
import { db, recalculateProductRating } from '../services/db.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { OrderDoc, ProductDoc, ReviewDoc } from '../services/types.ts';

export const reviewsRouter = Router();

const reviewSchema = z.object({
  productId: z.string().trim().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(4).max(1500),
});

const updateReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(4).max(1500),
});

reviewsRouter.get('/my', requireAuth, async (req, res) => {
  try {
    const reviews = await db.findAll<ReviewDoc>('reviews', (r) => r.userId === req.user!._id);
    const products = await db.findAll<ProductDoc>('products');
    const pMap = new Map(products.map((p) => [p._id, p]));
    const enriched = reviews.map((r) => ({
      ...r,
      productName: pMap.get(r.productId)?.name || 'Product',
      productImage: pMap.get(r.productId)?.images[0] || '',
    }));
    enriched.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, reviews: enriched });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load your reviews.' });
  }
});

reviewsRouter.get('/:productId', async (req, res) => {
  try {
    const reviews = await db.findAll<ReviewDoc>(
      'reviews',
      (r) => r.productId === req.params.productId
    );
    reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, reviews });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load product reviews.' });
  }
});

reviewsRouter.post('/', requireAuth, async (req, res) => {
  try {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Please select a rating (1-5) and write a brief review comment.',
      });
      return;
    }
    const product = await db.findById<ProductDoc>('products', parsed.data.productId);
    if (!product) {
      res.status(404).json({ success: false, message: 'Product not found.' });
      return;
    }

    // Check duplicate review
    const existing = await db.findOne<ReviewDoc>(
      'reviews',
      (r) => r.productId === product._id && r.userId === req.user!._id
    );
    if (existing) {
      res.status(409).json({
        success: false,
        message: 'You have already reviewed this product. You can edit your existing review instead.',
      });
      return;
    }

    // Require verified purchase (non-cancelled order containing this product)
    const userOrders = await db.findAll<OrderDoc>('orders', (o) => o.userId === req.user!._id);
    const hasPurchased = userOrders.some(
      (o) =>
        o.overallStatus !== 'Cancelled' &&
        o.fulfilmentGroups.some(
          (g) => g.status !== 'Cancelled' && g.items.some((it) => it.productId === product._id)
        )
    );
    if (!hasPurchased) {
      res.status(403).json({
        success: false,
        message: 'Only customers who have purchased this product can submit a review.',
      });
      return;
    }

    const review = await db.insert<ReviewDoc>('reviews', {
      productId: product._id,
      userId: req.user!._id,
      userName: req.user!.name,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    });
    await recalculateProductRating(product._id);
    res.status(201).json({ success: true, review });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to submit review.' });
  }
});

reviewsRouter.put('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findById<ReviewDoc>('reviews', req.params.id);
    if (!existing) {
      res.status(404).json({ success: false, message: 'Review not found.' });
      return;
    }
    if (existing.userId !== req.user!._id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, message: 'You can only edit your own reviews.' });
      return;
    }
    const parsed = updateReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid rating or comment.' });
      return;
    }
    const updated = await db.updateById<ReviewDoc>('reviews', existing._id, parsed.data);
    await recalculateProductRating(existing.productId);
    res.json({ success: true, review: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update review.' });
  }
});

reviewsRouter.delete('/:id', requireAuth, async (req, res) => {
  try {
    const existing = await db.findById<ReviewDoc>('reviews', req.params.id);
    if (!existing) {
      res.status(404).json({ success: false, message: 'Review not found.' });
      return;
    }
    if (existing.userId !== req.user!._id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, message: 'You can only delete your own reviews.' });
      return;
    }
    await db.deleteById('reviews', existing._id);
    await recalculateProductRating(existing.productId);
    res.json({ success: true, message: 'Review deleted.' });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to delete review.' });
  }
});
