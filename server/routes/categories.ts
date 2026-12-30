import { Router } from 'express';
import { z } from 'zod';
import { db } from '../services/db.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import { slugify } from '../utils/geo.ts';
import type { CategoryDoc, ProductDoc } from '../services/types.ts';

export const categoriesRouter = Router();

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

categoriesRouter.get('/', async (_req, res) => {
  try {
    const [categories, products] = await Promise.all([
      db.findAll<CategoryDoc>('categories'),
      db.findAll<ProductDoc>('products', (p) => p.isAvailable),
    ]);
    const counts = new Map<string, number>();
    for (const p of products) {
      counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1);
    }
    const enriched = categories.map((c) => ({
      ...c,
      productCount: counts.get(c._id) || 0,
    }));
    res.json({ success: true, categories: enriched });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load categories.' });
  }
});

categoriesRouter.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Please enter a valid category name.' });
      return;
    }
    const slug = slugify(parsed.data.name);
    const exists = await db.findOne<CategoryDoc>(
      'categories',
      (c) => c.slug === slug || c.name.toLowerCase() === parsed.data.name.toLowerCase()
    );
    if (exists) {
      res.status(409).json({ success: false, message: 'A category with this name already exists.' });
      return;
    }
    const category = await db.insert<CategoryDoc>('categories', {
      name: parsed.data.name,
      slug,
      description: parsed.data.description,
      isActive: parsed.data.isActive,
    });
    res.status(201).json({ success: true, category });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to create category.' });
  }
});

categoriesRouter.put('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const existing = await db.findById<CategoryDoc>('categories', req.params.id);
    if (!existing) {
      res.status(404).json({ success: false, message: 'Category not found.' });
      return;
    }
    const parsed = categorySchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid category update payload.' });
      return;
    }
    const updated = await db.updateById<CategoryDoc>('categories', existing._id, {
      ...parsed.data,
      ...(parsed.data.name ? { slug: slugify(parsed.data.name) } : {}),
    });
    res.json({ success: true, category: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update category.' });
  }
});

categoriesRouter.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const inUse = await db.count<ProductDoc>('products', (p) => p.categoryId === req.params.id);
    if (inUse > 0) {
      res.status(409).json({
        success: false,
        message: 'Cannot delete a category that still has products assigned.',
      });
      return;
    }
    const removed = await db.deleteById('categories', req.params.id);
    if (!removed) {
      res.status(404).json({ success: false, message: 'Category not found.' });
      return;
    }
    res.json({ success: true, message: 'Category deleted.' });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to delete category.' });
  }
});
