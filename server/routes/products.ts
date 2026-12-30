import { Router } from 'express';
import { z } from 'zod';
import { db } from '../services/db.ts';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.ts';
import { haversineKm, isValidCoordinate, sanitizeImageUrl } from '../utils/geo.ts';
import type { CategoryDoc, ProductDoc, RecentlyViewedDoc, SellerDoc } from '../services/types.ts';

export const productsRouter = Router();

const productSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(3000),
  categoryId: z.string().trim().min(1),
  price: z.coerce.number().positive(),
  stock: z.coerce.number().int().min(0),
  images: z.array(z.string()).optional().default([]),
  isAvailable: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  tags: z.array(z.string()).optional().default([]),
});

async function enrichProducts(
  products: ProductDoc[],
  userLat?: number | null,
  userLng?: number | null
) {
  const [sellers, categories] = await Promise.all([
    db.findAll<SellerDoc>('sellers'),
    db.findAll<CategoryDoc>('categories'),
  ]);
  const sellerMap = new Map(sellers.map((s) => [s._id, s]));
  const catMap = new Map(categories.map((c) => [c._id, c]));
  const hasUserCoords = userLat != null && userLng != null && isValidCoordinate(userLat, userLng);

  return products.map((p) => {
    const seller = sellerMap.get(p.sellerId);
    const cat = catMap.get(p.categoryId);
    const [sLng, sLat] = seller?.location?.coordinates || [NaN, NaN];
    const distanceKm = hasUserCoords
      ? haversineKm({ lat: userLat, lng: userLng }, { lat: sLat, lng: sLng })
      : null;
    return {
      ...p,
      categoryName: cat?.name || 'Other Local Products',
      sellerName: seller?.businessName || 'Local Seller',
      sellerCity: seller?.city || '',
      sellerNeighborhood: seller?.neighborhood || '',
      sellerPincode: seller?.pincode || '',
      sellerApprovalStatus: seller?.approvalStatus || 'pending',
      distanceKm,
    };
  });
}

productsRouter.get('/mine', requireAuth, requireRole('seller'), async (req, res) => {
  try {
    const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
    if (!seller) {
      res.status(404).json({ success: false, message: 'Seller profile not found.' });
      return;
    }
    const products = await db.findAll<ProductDoc>('products', (p) => p.sellerId === seller._id);
    const enriched = await enrichProducts(products);
    enriched.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, products: enriched });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load your products.' });
  }
});

productsRouter.get('/recently-viewed', requireAuth, async (req, res) => {
  try {
    const items = await db.findAll<RecentlyViewedDoc>(
      'recentlyViewed',
      (r) => r.userId === req.user!._id
    );
    items.sort((a, b) => b.viewedAt.localeCompare(a.viewedAt));
    const ids = items.slice(0, 8).map((i) => i.productId);
    const products = await db.findAll<ProductDoc>('products', (p) => ids.includes(p._id));
    const map = new Map(products.map((p) => [p._id, p]));
    const ordered = ids.map((id) => map.get(id)).filter((x): x is ProductDoc => Boolean(x));
    const enriched = await enrichProducts(ordered);
    res.json({ success: true, products: enriched });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load recently viewed products.' });
  }
});

productsRouter.get('/', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const sellerFilter = typeof req.query.seller === 'string' ? req.query.seller.trim() : '';
    const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
    const pincode = typeof req.query.pincode === 'string' ? req.query.pincode.trim() : '';
    const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== '' ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : null;
    const featured = req.query.featured === 'true';
    const popular = req.query.popular === 'true';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const lat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
    const lng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
    const inStockOnly = req.query.inStock === 'true';

    const rawProducts = await db.findAll<ProductDoc>('products', (p) => p.isAvailable);
    let enriched = await enrichProducts(rawProducts, lat, lng);
    enriched = enriched.filter((p) => p.sellerApprovalStatus === 'approved');

    if (featured) enriched = enriched.filter((p) => p.isFeatured);
    if (inStockOnly) enriched = enriched.filter((p) => p.stock > 0);
    if (category && category !== 'all') {
      const lower = category.toLowerCase();
      enriched = enriched.filter(
        (p) => p.categoryId === category || p.categoryName.toLowerCase() === lower
      );
    }
    if (sellerFilter) {
      const lower = sellerFilter.toLowerCase();
      enriched = enriched.filter(
        (p) => p.sellerId === sellerFilter || p.sellerName.toLowerCase().includes(lower)
      );
    }
    if (city) {
      enriched = enriched.filter(
        (p) =>
          p.sellerCity.toLowerCase().includes(city) ||
          p.sellerNeighborhood.toLowerCase().includes(city)
      );
    }
    if (pincode) {
      enriched = enriched.filter((p) => p.sellerPincode.startsWith(pincode));
    }
    if (minPrice != null && Number.isFinite(minPrice)) {
      enriched = enriched.filter((p) => p.price >= minPrice);
    }
    if (maxPrice != null && Number.isFinite(maxPrice)) {
      enriched = enriched.filter((p) => p.price <= maxPrice);
    }
    if (q) {
      enriched = enriched.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.sellerName.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (popular || sort === 'popular') {
      enriched.sort((a, b) => b.salesCount - a.salesCount);
    } else if (sort === 'price_asc') {
      enriched.sort((a, b) => a.price - b.price);
    } else if (sort === 'price_desc') {
      enriched.sort((a, b) => b.price - a.price);
    } else if (sort === 'rating') {
      enriched.sort((a, b) => b.ratingAvg - a.ratingAvg);
    } else if (sort === 'nearby') {
      enriched.sort((a, b) => {
        if (a.distanceKm == null && b.distanceKm == null) return 0;
        if (a.distanceKm == null) return 1;
        if (b.distanceKm == null) return -1;
        return a.distanceKm - b.distanceKm;
      });
    } else {
      enriched.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    res.json({ success: true, products: enriched });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load products.' });
  }
});

productsRouter.get('/:id', optionalAuth, async (req, res) => {
  try {
    const product = await db.findById<ProductDoc>('products', req.params.id);
    if (!product) {
      res.status(404).json({ success: false, message: 'Product not found.' });
      return;
    }
    const lat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
    const lng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
    const [enriched] = await enrichProducts([product], lat, lng);
    const seller = await db.findById<SellerDoc>('sellers', product.sellerId);
    const reviews = await db.findAll<any>('reviews', (r) => r.productId === product._id);
    reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (req.user) {
      const existing = await db.findOne<RecentlyViewedDoc>(
        'recentlyViewed',
        (r) => r.userId === req.user!._id && r.productId === product._id
      );
      if (existing) {
        await db.updateById<RecentlyViewedDoc>('recentlyViewed', existing._id, {
          viewedAt: new Date().toISOString(),
        });
      } else {
        await db.insert<RecentlyViewedDoc>('recentlyViewed', {
          userId: req.user._id,
          productId: product._id,
          viewedAt: new Date().toISOString(),
        });
      }
    }

    res.json({
      success: true,
      product: enriched,
      seller: seller
        ? {
            _id: seller._id,
            businessName: seller.businessName,
            description: seller.description,
            neighborhood: seller.neighborhood,
            city: seller.city,
            pincode: seller.pincode,
            address: seller.address,
            contactPhone: seller.contactPhone,
            ratingAvg: seller.ratingAvg,
            ratingCount: seller.ratingCount,
            location: seller.location,
          }
        : null,
      reviews,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load product details.' });
  }
});

productsRouter.post('/', requireAuth, requireRole('seller'), async (req, res) => {
  try {
    const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
    if (!seller) {
      res.status(404).json({ success: false, message: 'Seller profile not found.' });
      return;
    }
    if (seller.approvalStatus !== 'approved') {
      res.status(403).json({
        success: false,
        message: 'Your seller account must be approved by an administrator before publishing products.',
      });
      return;
    }
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Please fill out all required product fields with valid values.',
        errors: parsed.error.flatten(),
      });
      return;
    }
    const category = await db.findById<CategoryDoc>('categories', parsed.data.categoryId);
    if (!category) {
      res.status(400).json({ success: false, message: 'Selected category does not exist.' });
      return;
    }
    const product = await db.insert<ProductDoc>('products', {
      sellerId: seller._id,
      categoryId: category._id,
      name: parsed.data.name,
      description: parsed.data.description,
      price: parsed.data.price,
      stock: parsed.data.stock,
      images: parsed.data.images.map(sanitizeImageUrl).filter(Boolean),
      isAvailable: parsed.data.isAvailable,
      isFeatured: parsed.data.isFeatured,
      tags: parsed.data.tags.map((t) => t.trim()).filter(Boolean).slice(0, 12),
      ratingAvg: 0,
      ratingCount: 0,
      salesCount: 0,
    });
    res.status(201).json({ success: true, product });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to create product.' });
  }
});

productsRouter.put('/:id', requireAuth, requireRole('seller', 'admin'), async (req, res) => {
  try {
    const product = await db.findById<ProductDoc>('products', req.params.id);
    if (!product) {
      res.status(404).json({ success: false, message: 'Product not found.' });
      return;
    }
    if (req.user!.role === 'seller') {
      const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
      if (!seller || product.sellerId !== seller._id) {
        res.status(403).json({ success: false, message: 'You can only edit your own products.' });
        return;
      }
    }
    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid product update fields.' });
      return;
    }
    const patch: Partial<ProductDoc> = { ...parsed.data };
    if (parsed.data.images) {
      patch.images = parsed.data.images.map(sanitizeImageUrl).filter(Boolean);
    }
    if (parsed.data.tags) {
      patch.tags = parsed.data.tags.map((t) => t.trim()).filter(Boolean).slice(0, 12);
    }
    const updated = await db.updateById<ProductDoc>('products', product._id, patch);
    res.json({ success: true, product: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update product.' });
  }
});

productsRouter.delete('/:id', requireAuth, requireRole('seller', 'admin'), async (req, res) => {
  try {
    const product = await db.findById<ProductDoc>('products', req.params.id);
    if (!product) {
      res.status(404).json({ success: false, message: 'Product not found.' });
      return;
    }
    if (req.user!.role === 'seller') {
      const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
      if (!seller || product.sellerId !== seller._id) {
        res.status(403).json({ success: false, message: 'You can only delete your own products.' });
        return;
      }
    }
    await db.deleteById('products', product._id);
    res.json({ success: true, message: 'Product deleted.' });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to delete product.' });
  }
});
