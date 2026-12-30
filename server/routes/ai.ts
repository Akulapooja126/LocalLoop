import { Router } from 'express';
import { z } from 'zod';
import { db } from '../services/db.ts';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.ts';
import {
  AiServiceError,
  generateProductDescription,
  rankRecommendationsWithGemini,
  suggestCategory,
} from '../services/gemini.ts';
import type {
  CategoryDoc,
  OrderDoc,
  ProductDoc,
  RecentlyViewedDoc,
  SellerDoc,
  WishlistDoc,
} from '../services/types.ts';

export const aiRouter = Router();

aiRouter.post(
  '/generate-description',
  requireAuth,
  requireRole('seller', 'admin'),
  async (req, res) => {
    try {
      const schema = z.object({
        name: z.string().trim().min(2).max(160),
        category: z.string().trim().max(80).optional().default('Local Product'),
        details: z.string().trim().min(4).max(1000),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: 'Enter a product name and key product details to generate a description.',
        });
        return;
      }
      const description = await generateProductDescription(parsed.data);
      res.json({ success: true, description, source: 'gemini' });
    } catch (err) {
      if (err instanceof AiServiceError) {
        res.status(err.status).json({
          success: false,
          code: err.code,
          message: err.message,
        });
        return;
      }
      res.status(500).json({ success: false, message: 'Failed to generate product description.' });
    }
  }
);

aiRouter.post(
  '/suggest-category',
  requireAuth,
  requireRole('seller', 'admin'),
  async (req, res) => {
    try {
      const schema = z.object({
        name: z.string().trim().min(2).max(160),
        description: z.string().trim().min(4).max(2000),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: 'Enter a product name and description first.',
        });
        return;
      }
      const categories = await db.findAll<CategoryDoc>('categories', (c) => c.isActive);
      const names = categories.map((c) => c.name);
      const result = await suggestCategory({
        name: parsed.data.name,
        description: parsed.data.description,
        categories: names,
      });
      const matchedDoc = categories.find((c) => c.name === result.category);
      res.json({
        success: true,
        categoryId: matchedDoc?._id || categories[0]?._id || '',
        categoryName: result.category,
        confidenceReason: result.confidenceReason,
        source: 'gemini',
      });
    } catch (err) {
      if (err instanceof AiServiceError) {
        res.status(err.status).json({
          success: false,
          code: err.code,
          message: err.message,
        });
        return;
      }
      res.status(500).json({ success: false, message: 'Failed to suggest category.' });
    }
  }
);

aiRouter.get('/recommendations', optionalAuth, async (req, res) => {
  try {
    const [products, categories, sellers] = await Promise.all([
      db.findAll<ProductDoc>('products', (p) => p.isAvailable && p.stock > 0),
      db.findAll<CategoryDoc>('categories'),
      db.findAll<SellerDoc>('sellers', (s) => s.approvalStatus === 'approved'),
    ]);
    const cMap = new Map(categories.map((c) => [c._id, c]));
    const sMap = new Map(sellers.map((s) => [s._id, s]));
    const approvedProducts = products.filter((p) => sMap.has(p.sellerId));

    const preferredCategories = new Map<string, number>();
    const excludeIds = new Set<string>();

    if (req.user) {
      const [recent, wishlist, orders] = await Promise.all([
        db.findAll<RecentlyViewedDoc>('recentlyViewed', (r) => r.userId === req.user!._id),
        db.findAll<WishlistDoc>('wishlists', (w) => w.userId === req.user!._id),
        db.findAll<OrderDoc>('orders', (o) => o.userId === req.user!._id),
      ]);
      const pMap = new Map(approvedProducts.map((p) => [p._id, p]));

      for (const r of recent) {
        const prod = pMap.get(r.productId);
        if (prod) preferredCategories.set(prod.categoryId, (preferredCategories.get(prod.categoryId) || 0) + 1);
      }
      for (const w of wishlist) {
        const prod = pMap.get(w.productId);
        if (prod) preferredCategories.set(prod.categoryId, (preferredCategories.get(prod.categoryId) || 0) + 2);
      }
      for (const o of orders) {
        for (const g of o.fulfilmentGroups) {
          for (const it of g.items) {
            const prod = pMap.get(it.productId);
            if (prod) preferredCategories.set(prod.categoryId, (preferredCategories.get(prod.categoryId) || 0) + 3);
            excludeIds.add(it.productId);
          }
        }
      }
    }

    const candidates = approvedProducts
      .map((p) => ({
        ...p,
        categoryName: cMap.get(p.categoryId)?.name || 'Other Local Products',
        sellerName: sMap.get(p.sellerId)?.businessName || 'Local Seller',
        sellerCity: sMap.get(p.sellerId)?.city || '',
        score:
          (preferredCategories.get(p.categoryId) || 0) * 15 +
          p.salesCount * 0.5 +
          p.ratingAvg * 4 +
          (excludeIds.has(p._id) ? -10 : 0),
      }))
      .sort((a, b) => b.score - a.score);

    const ruleFallback = candidates.slice(0, 4);

    if (candidates.length === 0) {
      res.json({
        success: true,
        source: 'rule-based',
        reason: 'No products currently available.',
        notice: null,
        products: [],
      });
      return;
    }

    // Attempt Gemini ranking when API key is present
    const topPrefCats = Array.from(preferredCategories.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => cMap.get(id)?.name)
      .filter(Boolean);

    const userSummary = req.user
      ? topPrefCats.length > 0
        ? `Returning shopper interested in ${topPrefCats.join(', ')}. Prefers local independent sellers.`
        : 'Signed-in shopper browsing popular neighborhood crafts and essentials.'
      : 'First-time visitor exploring bestselling local goods across categories.';

    try {
      const ranked = await rankRecommendationsWithGemini({
        userSummary,
        candidates: candidates.slice(0, 12).map((c) => ({
          _id: c._id,
          name: c.name,
          categoryName: c.categoryName,
          price: c.price,
          salesCount: c.salesCount,
        })),
      });
      const cById = new Map(candidates.map((c) => [c._id, c]));
      const ordered = ranked.orderedIds
        .map((id) => cById.get(id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 4);

      res.json({
        success: true,
        source: 'gemini',
        reason: ranked.reason,
        notice: null,
        products: ordered.length > 0 ? ordered : ruleFallback,
      });
    } catch (err) {
      const msg =
        err instanceof AiServiceError
          ? err.message
          : 'AI ranking temporarily unavailable; showing popularity-based picks.';
      res.json({
        success: true,
        source: 'rule-based',
        reason:
          topPrefCats.length > 0
            ? `Based on your interest in ${topPrefCats.join(', ')} and local popularity.`
            : 'Popular local finds ranked by neighborhood orders and ratings.',
        notice: msg,
        products: ruleFallback,
      });
    }
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load recommendations.' });
  }
});
