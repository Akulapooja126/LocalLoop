import { Router } from 'express';
import { z } from 'zod';
import { db } from '../services/db.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { CategoryDoc, ProductDoc, SellerDoc, WishlistDoc } from '../services/types.ts';

export const wishlistRouter = Router();

const addWishlistSchema = z.object({
  productId: z.string().trim().min(1),
});

wishlistRouter.get('/', requireAuth, async (req, res) => {
  try {
    const entries = await db.findAll<WishlistDoc>(
      'wishlists',
      (w) => w.userId === req.user!._id
    );
    const [products, sellers, categories] = await Promise.all([
      db.findAll<ProductDoc>('products'),
      db.findAll<SellerDoc>('sellers'),
      db.findAll<CategoryDoc>('categories'),
    ]);
    const pMap = new Map(products.map((p) => [p._id, p]));
    const sMap = new Map(sellers.map((s) => [s._id, s]));
    const cMap = new Map(categories.map((c) => [c._id, c]));

    const items = entries
      .map((entry) => {
        const p = pMap.get(entry.productId);
        if (!p) return null;
        return {
          ...p,
          categoryName: cMap.get(p.categoryId)?.name || 'Other Local Products',
          sellerName: sMap.get(p.sellerId)?.businessName || 'Local Seller',
          sellerCity: sMap.get(p.sellerId)?.city || '',
          wishlistedAt: entry.createdAt,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    res.json({ success: true, items, productIds: items.map((i) => i._id) });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load wishlist.' });
  }
});

wishlistRouter.post('/', requireAuth, async (req, res) => {
  try {
    const parsed = addWishlistSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Valid productId is required.' });
      return;
    }
    const product = await db.findById<ProductDoc>('products', parsed.data.productId);
    if (!product) {
      res.status(404).json({ success: false, message: 'Product not found.' });
      return;
    }
    const existing = await db.findOne<WishlistDoc>(
      'wishlists',
      (w) => w.userId === req.user!._id && w.productId === product._id
    );
    if (!existing) {
      await db.insert<WishlistDoc>('wishlists', {
        userId: req.user!._id,
        productId: product._id,
      });
    }
    res.status(201).json({ success: true, message: 'Saved to wishlist.' });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to add to wishlist.' });
  }
});

wishlistRouter.delete('/:productId', requireAuth, async (req, res) => {
  try {
    await db.deleteMany<WishlistDoc>(
      'wishlists',
      (w) => w.userId === req.user!._id && w.productId === req.params.productId
    );
    res.json({ success: true, message: 'Removed from wishlist.' });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to remove from wishlist.' });
  }
});
