import { Router } from 'express';
import { z } from 'zod';
import { db } from '../services/db.ts';
import { requireAuth } from '../middleware/auth.ts';
import type { CartDoc, ProductDoc, SellerDoc } from '../services/types.ts';

export const cartRouter = Router();

const addSchema = z.object({
  productId: z.string().trim().min(1),
  quantity: z.coerce.number().int().min(1).max(99).default(1),
});

const updateSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(99),
});

async function buildCartResponse(userId: string) {
  let cart = await db.findOne<CartDoc>('carts', (c) => c.userId === userId);
  if (!cart) {
    cart = await db.insert<CartDoc>('carts', { userId, items: [] });
  }
  const [products, sellers] = await Promise.all([
    db.findAll<ProductDoc>('products'),
    db.findAll<SellerDoc>('sellers'),
  ]);
  const productMap = new Map(products.map((p) => [p._id, p]));
  const sellerMap = new Map(sellers.map((s) => [s._id, s]));

  const detailedItems = cart.items
    .map((item) => {
      const product = productMap.get(item.productId);
      if (!product) return null;
      const seller = sellerMap.get(product.sellerId);
      return {
        _id: item._id,
        productId: product._id,
        quantity: item.quantity,
        name: product.name,
        price: product.price,
        stock: product.stock,
        isAvailable: product.isAvailable,
        image: product.images[0] || '',
        sellerId: product.sellerId,
        sellerName: seller?.businessName || 'Local Seller',
        lineTotal: Math.round(product.price * item.quantity * 100) / 100,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const subtotal = Math.round(detailedItems.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100;
  const deliveryFee = subtotal === 0 || subtotal >= 999 ? 0 : 49;
  const total = Math.round((subtotal + deliveryFee) * 100) / 100;

  return {
    items: detailedItems,
    itemCount: detailedItems.reduce((sum, i) => sum + i.quantity, 0),
    subtotal,
    deliveryFee,
    total,
  };
}

cartRouter.get('/', requireAuth, async (req, res) => {
  try {
    const cart = await buildCartResponse(req.user!._id);
    res.json({ success: true, cart });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load shopping cart.' });
  }
});

cartRouter.post('/', requireAuth, async (req, res) => {
  try {
    const parsed = addSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid product or quantity.' });
      return;
    }
    const product = await db.findById<ProductDoc>('products', parsed.data.productId);
    if (!product || !product.isAvailable) {
      res.status(404).json({ success: false, message: 'Product is not currently available.' });
      return;
    }
    let cart = await db.findOne<CartDoc>('carts', (c) => c.userId === req.user!._id);
    if (!cart) {
      cart = await db.insert<CartDoc>('carts', { userId: req.user!._id, items: [] });
    }
    const existingIdx = cart.items.findIndex((i) => i.productId === product._id);
    const nextQty =
      existingIdx >= 0
        ? cart.items[existingIdx].quantity + parsed.data.quantity
        : parsed.data.quantity;

    if (nextQty > product.stock) {
      res.status(400).json({
        success: false,
        message: `Only ${product.stock} item(s) available in stock for ${product.name}.`,
      });
      return;
    }

    const updatedItems = [...cart.items];
    if (existingIdx >= 0) {
      updatedItems[existingIdx] = { ...updatedItems[existingIdx], quantity: nextQty };
    } else {
      updatedItems.push({ _id: db.newId(), productId: product._id, quantity: nextQty });
    }
    await db.updateById<CartDoc>('carts', cart._id, { items: updatedItems });
    const fullCart = await buildCartResponse(req.user!._id);
    res.status(201).json({ success: true, cart: fullCart });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to add item to cart.' });
  }
});

cartRouter.put('/:itemId', requireAuth, async (req, res) => {
  try {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Quantity must be between 1 and 99.' });
      return;
    }
    const cart = await db.findOne<CartDoc>('carts', (c) => c.userId === req.user!._id);
    if (!cart) {
      res.status(404).json({ success: false, message: 'Cart not found.' });
      return;
    }
    const idx = cart.items.findIndex(
      (i) => i._id === req.params.itemId || i.productId === req.params.itemId
    );
    if (idx === -1) {
      res.status(404).json({ success: false, message: 'Cart item not found.' });
      return;
    }
    const product = await db.findById<ProductDoc>('products', cart.items[idx].productId);
    if (!product || !product.isAvailable) {
      res.status(400).json({ success: false, message: 'This product is no longer available.' });
      return;
    }
    if (parsed.data.quantity > product.stock) {
      res.status(400).json({
        success: false,
        message: `Only ${product.stock} unit(s) currently in stock.`,
      });
      return;
    }
    const updatedItems = [...cart.items];
    updatedItems[idx] = { ...updatedItems[idx], quantity: parsed.data.quantity };
    await db.updateById<CartDoc>('carts', cart._id, { items: updatedItems });
    const fullCart = await buildCartResponse(req.user!._id);
    res.json({ success: true, cart: fullCart });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update cart quantity.' });
  }
});

cartRouter.delete('/:itemId', requireAuth, async (req, res) => {
  try {
    const cart = await db.findOne<CartDoc>('carts', (c) => c.userId === req.user!._id);
    if (!cart) {
      res.status(404).json({ success: false, message: 'Cart not found.' });
      return;
    }
    const updatedItems = cart.items.filter(
      (i) => i._id !== req.params.itemId && i.productId !== req.params.itemId
    );
    await db.updateById<CartDoc>('carts', cart._id, { items: updatedItems });
    const fullCart = await buildCartResponse(req.user!._id);
    res.json({ success: true, cart: fullCart });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to remove item from cart.' });
  }
});

cartRouter.delete('/', requireAuth, async (req, res) => {
  try {
    const cart = await db.findOne<CartDoc>('carts', (c) => c.userId === req.user!._id);
    if (cart) {
      await db.updateById<CartDoc>('carts', cart._id, { items: [] });
    }
    res.json({
      success: true,
      cart: { items: [], itemCount: 0, subtotal: 0, deliveryFee: 0, total: 0 },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to clear cart.' });
  }
});
