import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db, recalculateSellerRating } from '../services/db.ts';
import {
  requireAuth,
  requireRole,
  setSessionCookie,
  signSessionToken,
} from '../middleware/auth.ts';
import { haversineKm, isValidCoordinate, sanitizeImageUrl, slugify } from '../utils/geo.ts';
import type { ProductDoc, SellerDoc, SellerReviewDoc, UserDoc } from '../services/types.ts';

export const sellersRouter = Router();

const sellerRegisterSchema = z.object({
  ownerName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(6).max(100),
  phone: z.string().trim().min(6).max(30),
  businessName: z.string().trim().min(2).max(140),
  description: z.string().trim().min(10).max(1200),
  address: z.string().trim().min(5).max(240),
  neighborhood: z.string().trim().max(100).optional().default(''),
  city: z.string().trim().min(2).max(80),
  pincode: z.string().trim().min(4).max(16),
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  categories: z.array(z.string()).optional().default([]),
});

const sellerProfileSchema = z.object({
  businessName: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(1200).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  address: z.string().trim().min(3).max(240).optional(),
  neighborhood: z.string().trim().max(100).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  pincode: z.string().trim().min(4).max(16).optional(),
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  categories: z.array(z.string()).optional(),
  businessImages: z.array(z.string()).optional(),
});

const sellerReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(4).max(1500),
});

function formatSellerWithDistance(seller: SellerDoc, userLat?: number | null, userLng?: number | null) {
  const [sLng, sLat] = seller.location?.coordinates || [NaN, NaN];
  const distanceKm =
    userLat != null && userLng != null
      ? haversineKm({ lat: userLat, lng: userLng }, { lat: sLat, lng: sLng })
      : null;
  return {
    ...seller,
    distanceKm,
  };
}

sellersRouter.post('/register', async (req, res) => {
  try {
    const parsed = sellerRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Please complete all required seller registration fields accurately.',
        errors: parsed.error.flatten(),
      });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const existingUser = await db.findOne<UserDoc>('users', (u) => u.email.toLowerCase() === email);
    if (existingUser) {
      res.status(409).json({
        success: false,
        message: 'An account with this email already exists. Sign in instead.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await db.insert<UserDoc>('users', {
      name: parsed.data.ownerName,
      email,
      passwordHash,
      phone: parsed.data.phone,
      role: 'seller',
      isActive: true,
    });

    const hasValidCoords = isValidCoordinate(parsed.data.lat, parsed.data.lng);
    const coordinates: [number, number] = hasValidCoords
      ? [Number(parsed.data.lng), Number(parsed.data.lat)]
      : [0, 0];

    let slug = slugify(parsed.data.businessName);
    const existingSlug = await db.findOne<SellerDoc>('sellers', (s) => s.slug === slug);
    if (existingSlug) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const seller = await db.insert<SellerDoc>('sellers', {
      userId: user._id,
      businessName: parsed.data.businessName,
      slug,
      description: parsed.data.description,
      contactEmail: email,
      contactPhone: parsed.data.phone,
      address: parsed.data.address,
      neighborhood: parsed.data.neighborhood,
      city: parsed.data.city,
      pincode: parsed.data.pincode,
      location: {
        type: 'Point',
        coordinates,
      },
      businessImages: [],
      categories: parsed.data.categories,
      approvalStatus: 'pending',
      rejectionReason: '',
      ratingAvg: 0,
      ratingCount: 0,
    });

    // Notify all admins of new seller application
    const admins = await db.findAll<UserDoc>('users', (u) => u.role === 'admin');
    for (const admin of admins) {
      await db.insert('notifications', {
        userId: admin._id,
        title: 'New seller application',
        message: `${seller.businessName} in ${seller.city} requested approval.`,
        type: 'seller',
        link: '/admin',
        isRead: false,
      });
    }

    const token = signSessionToken(user);
    setSessionCookie(res, token);
    res.status(201).json({
      success: true,
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
      },
      seller,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to register seller account.' });
  }
});

sellersRouter.get('/nearby', async (req, res) => {
  try {
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : null;
    const maxKm = req.query.radiusKm ? Number(req.query.radiusKm) : null;
    const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
    const pincode = typeof req.query.pincode === 'string' ? req.query.pincode.trim() : '';

    const hasUserCoords = lat != null && lng != null && isValidCoordinate(lat, lng);
    const [sellers, products] = await Promise.all([
      db.findAll<SellerDoc>('sellers', (s) => s.approvalStatus === 'approved'),
      db.findAll<ProductDoc>('products', (p) => p.isAvailable),
    ]);

    const productCounts = new Map<string, number>();
    for (const p of products) {
      productCounts.set(p.sellerId, (productCounts.get(p.sellerId) || 0) + 1);
    }

    let enriched = sellers.map((s) => ({
      ...formatSellerWithDistance(s, hasUserCoords ? lat : null, hasUserCoords ? lng : null),
      productCount: productCounts.get(s._id) || 0,
    }));

    if (city) {
      enriched = enriched.filter(
        (s) =>
          s.city.toLowerCase().includes(city) ||
          s.neighborhood.toLowerCase().includes(city)
      );
    }
    if (pincode) {
      enriched = enriched.filter((s) => s.pincode.startsWith(pincode));
    }
    if (hasUserCoords && maxKm != null && Number.isFinite(maxKm) && maxKm > 0) {
      enriched = enriched.filter((s) => s.distanceKm != null && s.distanceKm <= maxKm);
    }

    if (hasUserCoords) {
      enriched.sort((a, b) => {
        if (a.distanceKm == null && b.distanceKm == null) return 0;
        if (a.distanceKm == null) return 1;
        if (b.distanceKm == null) return -1;
        return a.distanceKm - b.distanceKm;
      });
    } else {
      enriched.sort((a, b) => b.ratingAvg - a.ratingAvg);
    }

    res.json({
      success: true,
      hasUserCoordinates: hasUserCoords,
      sellers: enriched,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to fetch nearby sellers.' });
  }
});

sellersRouter.get('/me', requireAuth, requireRole('seller'), async (req, res) => {
  try {
    const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
    if (!seller) {
      res.status(404).json({ success: false, message: 'Seller profile not found.' });
      return;
    }
    res.json({ success: true, seller });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load seller profile.' });
  }
});

sellersRouter.put('/profile', requireAuth, requireRole('seller'), async (req, res) => {
  try {
    const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
    if (!seller) {
      res.status(404).json({ success: false, message: 'Seller profile not found.' });
      return;
    }
    const parsed = sellerProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid seller profile data.' });
      return;
    }
    const patch: Partial<SellerDoc> = {};
    if (parsed.data.businessName !== undefined) patch.businessName = parsed.data.businessName;
    if (parsed.data.description !== undefined) patch.description = parsed.data.description;
    if (parsed.data.contactPhone !== undefined) patch.contactPhone = parsed.data.contactPhone;
    if (parsed.data.address !== undefined) patch.address = parsed.data.address;
    if (parsed.data.neighborhood !== undefined) patch.neighborhood = parsed.data.neighborhood;
    if (parsed.data.city !== undefined) patch.city = parsed.data.city;
    if (parsed.data.pincode !== undefined) patch.pincode = parsed.data.pincode;
    if (parsed.data.categories !== undefined) patch.categories = parsed.data.categories;
    if (parsed.data.businessImages !== undefined) {
      patch.businessImages = parsed.data.businessImages.map(sanitizeImageUrl).filter(Boolean);
    }
    if (
      parsed.data.lat !== undefined &&
      parsed.data.lng !== undefined &&
      isValidCoordinate(parsed.data.lat, parsed.data.lng)
    ) {
      patch.location = {
        type: 'Point',
        coordinates: [Number(parsed.data.lng), Number(parsed.data.lat)],
      };
    }

    const updated = await db.updateById<SellerDoc>('sellers', seller._id, patch);
    res.json({ success: true, seller: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update seller profile.' });
  }
});

sellersRouter.get('/', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const city = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : null;
    const hasCoords = lat != null && lng != null && isValidCoordinate(lat, lng);

    const [sellers, products] = await Promise.all([
      db.findAll<SellerDoc>('sellers', (s) => s.approvalStatus === 'approved'),
      db.findAll<ProductDoc>('products', (p) => p.isAvailable),
    ]);
    const productCounts = new Map<string, number>();
    for (const p of products) {
      productCounts.set(p.sellerId, (productCounts.get(p.sellerId) || 0) + 1);
    }

    let list = sellers.map((s) => ({
      ...formatSellerWithDistance(s, hasCoords ? lat : null, hasCoords ? lng : null),
      productCount: productCounts.get(s._id) || 0,
    }));

    if (q) {
      list = list.filter(
        (s) =>
          s.businessName.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.neighborhood.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q)
      );
    }
    if (city) {
      list = list.filter(
        (s) => s.city.toLowerCase().includes(city) || s.neighborhood.toLowerCase().includes(city)
      );
    }

    res.json({ success: true, sellers: list });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load sellers.' });
  }
});

sellersRouter.get('/:id', async (req, res) => {
  try {
    const seller = await db.findById<SellerDoc>('sellers', req.params.id);
    if (!seller || seller.approvalStatus !== 'approved') {
      res.status(404).json({ success: false, message: 'Seller not found.' });
      return;
    }
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : null;
    const hasCoords = lat != null && lng != null && isValidCoordinate(lat, lng);

    const [products, reviews] = await Promise.all([
      db.findAll<ProductDoc>('products', (p) => p.sellerId === seller._id && p.isAvailable),
      db.findAll<SellerReviewDoc>('sellerReviews', (r) => r.sellerId === seller._id),
    ]);
    reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({
      success: true,
      seller: formatSellerWithDistance(seller, hasCoords ? lat : null, hasCoords ? lng : null),
      products,
      reviews,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load seller storefront.' });
  }
});

sellersRouter.post('/:id/reviews', requireAuth, async (req, res) => {
  try {
    const seller = await db.findById<SellerDoc>('sellers', req.params.id);
    if (!seller || seller.approvalStatus !== 'approved') {
      res.status(404).json({ success: false, message: 'Seller not found.' });
      return;
    }
    const parsed = sellerReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Please provide a 1-5 rating and short review.' });
      return;
    }
    const existing = await db.findOne<SellerReviewDoc>(
      'sellerReviews',
      (r) => r.sellerId === seller._id && r.userId === req.user!._id
    );
    if (existing) {
      const updated = await db.updateById<SellerReviewDoc>('sellerReviews', existing._id, {
        rating: parsed.data.rating,
        comment: parsed.data.comment,
      });
      await recalculateSellerRating(seller._id);
      res.json({ success: true, review: updated });
      return;
    }
    const review = await db.insert<SellerReviewDoc>('sellerReviews', {
      sellerId: seller._id,
      userId: req.user!._id,
      userName: req.user!.name,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    });
    await recalculateSellerRating(seller._id);
    res.status(201).json({ success: true, review });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to submit seller review.' });
  }
});
