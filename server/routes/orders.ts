import { Router } from 'express';
import { z } from 'zod';
import { db } from '../services/db.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import type {
  CartDoc,
  OrderDoc,
  OrderItemSnapshot,
  OrderStatus,
  ProductDoc,
  SellerDoc,
  SellerFulfilmentGroup,
} from '../services/types.ts';

export const ordersRouter = Router();

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped / Ready for Pickup',
  'Delivered',
  'Cancelled',
];

const createOrderSchema = z.object({
  shippingAddress: z.object({
    label: z.string().trim().optional().default('Home'),
    recipientName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(6).max(30),
    line1: z.string().trim().min(3).max(200),
    line2: z.string().trim().max(200).optional().default(''),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().max(80).optional().default(''),
    pincode: z.string().trim().min(4).max(16),
  }),
  paymentMethod: z.enum(['COD', 'DEMO_PAYMENT']),
  notes: z.string().trim().max(400).optional().default(''),
});

const updateStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES as [OrderStatus, ...OrderStatus[]]),
  sellerId: z.string().trim().optional(),
  note: z.string().trim().max(300).optional().default(''),
});

function deriveOverallStatus(groups: SellerFulfilmentGroup[]): OrderStatus {
  if (groups.length === 0) return 'Pending';
  if (groups.every((g) => g.status === 'Cancelled')) return 'Cancelled';
  const active = groups.filter((g) => g.status !== 'Cancelled');
  if (active.every((g) => g.status === 'Delivered')) return 'Delivered';
  const rank: Record<OrderStatus, number> = {
    Pending: 0,
    Confirmed: 1,
    Processing: 2,
    'Shipped / Ready for Pickup': 3,
    Delivered: 4,
    Cancelled: -1,
  };
  let lowest = active[0].status;
  for (const g of active) {
    if (rank[g.status] < rank[lowest]) lowest = g.status;
  }
  return lowest;
}

ordersRouter.post('/', requireAuth, async (req, res) => {
  try {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: 'Please provide a complete delivery address and payment method.',
      });
      return;
    }

    const cart = await db.findOne<CartDoc>('carts', (c) => c.userId === req.user!._id);
    if (!cart || cart.items.length === 0) {
      res.status(400).json({ success: false, message: 'Your shopping cart is empty.' });
      return;
    }

    const [products, sellers] = await Promise.all([
      db.findAll<ProductDoc>('products'),
      db.findAll<SellerDoc>('sellers'),
    ]);
    const pMap = new Map(products.map((p) => [p._id, p]));
    const sMap = new Map(sellers.map((s) => [s._id, s]));

    // Validate stock and build price snapshots grouped by seller
    const bySeller = new Map<string, OrderItemSnapshot[]>();
    const stockUpdates: Array<{ product: ProductDoc; qty: number }> = [];

    for (const item of cart.items) {
      const product = pMap.get(item.productId);
      if (!product || !product.isAvailable) {
        res.status(400).json({
          success: false,
          message: 'One or more products in your cart are no longer available.',
        });
        return;
      }
      if (item.quantity > product.stock) {
        res.status(400).json({
          success: false,
          message: `Insufficient stock for "${product.name}". Available: ${product.stock}.`,
        });
        return;
      }
      const lineTotal = Math.round(product.price * item.quantity * 100) / 100;
      const snapshot: OrderItemSnapshot = {
        productId: product._id,
        sellerId: product.sellerId,
        nameSnapshot: product.name,
        priceSnapshot: product.price,
        imageSnapshot: product.images[0] || '',
        quantity: item.quantity,
        lineTotal,
      };
      const list = bySeller.get(product.sellerId) || [];
      list.push(snapshot);
      bySeller.set(product.sellerId, list);
      stockUpdates.push({ product, qty: item.quantity });
    }

    const ts = new Date().toISOString();
    const fulfilmentGroups: SellerFulfilmentGroup[] = [];
    let subtotal = 0;

    for (const [sellerId, items] of bySeller.entries()) {
      const seller = sMap.get(sellerId);
      const groupSub = Math.round(items.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100;
      subtotal += groupSub;
      fulfilmentGroups.push({
        sellerId,
        sellerName: seller?.businessName || 'Local Seller',
        subtotal: groupSub,
        status: 'Pending',
        statusHistory: [{ status: 'Pending', note: 'Order placed by customer.', updatedAt: ts }],
        items,
      });
    }

    subtotal = Math.round(subtotal * 100) / 100;
    const deliveryFee = subtotal >= 999 ? 0 : 49;
    const total = Math.round((subtotal + deliveryFee) * 100) / 100;
    const orderNumber = `LL-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    // Decrement product stock and increment salesCount
    for (const upd of stockUpdates) {
      await db.updateById<ProductDoc>('products', upd.product._id, {
        stock: Math.max(0, upd.product.stock - upd.qty),
        salesCount: upd.product.salesCount + upd.qty,
      });
    }

    const order = await db.insert<OrderDoc>('orders', {
      orderNumber,
      userId: req.user!._id,
      shippingAddress: parsed.data.shippingAddress,
      paymentMethod: parsed.data.paymentMethod,
      paymentStatus:
        parsed.data.paymentMethod === 'DEMO_PAYMENT'
          ? 'Demo Verified (No Real Charge)'
          : 'Pending on Delivery',
      subtotal,
      deliveryFee,
      total,
      overallStatus: 'Pending',
      fulfilmentGroups,
      notes: parsed.data.notes,
    });

    // Clear cart
    await db.updateById<CartDoc>('carts', cart._id, { items: [] });

    // Customer notification
    await db.insert('notifications', {
      userId: req.user!._id,
      title: `Order ${orderNumber} placed`,
      message: `Your order of ₹${total.toLocaleString('en-IN')} has been sent to ${fulfilmentGroups.length} local seller(s).`,
      type: 'order',
      link: '/dashboard',
      isRead: false,
    });

    // Notify each seller
    for (const group of fulfilmentGroups) {
      const seller = sMap.get(group.sellerId);
      if (seller) {
        await db.insert('notifications', {
          userId: seller.userId,
          title: `New order ${orderNumber}`,
          message: `You received a new order worth ₹${group.subtotal.toLocaleString('en-IN')} from ${parsed.data.shippingAddress.recipientName}.`,
          type: 'order',
          link: '/seller',
          isRead: false,
        });
      }
    }

    res.status(201).json({ success: true, order });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to place order.' });
  }
});

ordersRouter.get('/my', requireAuth, async (req, res) => {
  try {
    const orders = await db.findAll<OrderDoc>('orders', (o) => o.userId === req.user!._id);
    orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, orders });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load your orders.' });
  }
});

ordersRouter.get('/seller', requireAuth, requireRole('seller'), async (req, res) => {
  try {
    const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
    if (!seller) {
      res.status(404).json({ success: false, message: 'Seller profile not found.' });
      return;
    }
    const allOrders = await db.findAll<OrderDoc>('orders');
    const sellerOrders = allOrders
      .filter((o) => o.fulfilmentGroups.some((g) => g.sellerId === seller._id))
      .map((o) => {
        const group = o.fulfilmentGroups.find((g) => g.sellerId === seller._id)!;
        return {
          _id: o._id,
          orderNumber: o.orderNumber,
          createdAt: o.createdAt,
          paymentMethod: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          customerName: o.shippingAddress.recipientName,
          customerPhone: o.shippingAddress.phone,
          deliveryCity: o.shippingAddress.city,
          deliveryPincode: o.shippingAddress.pincode,
          deliveryLine1: o.shippingAddress.line1,
          fulfilmentGroup: group,
        };
      });
    sellerOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ success: true, orders: sellerOrders });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load seller orders.' });
  }
});

ordersRouter.get('/:id', requireAuth, async (req, res) => {
  try {
    const order = await db.findById<OrderDoc>('orders', req.params.id);
    if (!order) {
      res.status(404).json({ success: false, message: 'Order not found.' });
      return;
    }
    if (req.user!.role === 'customer' && order.userId !== req.user!._id) {
      res.status(403).json({ success: false, message: 'Access denied to this order.' });
      return;
    }
    if (req.user!.role === 'seller') {
      const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
      if (!seller || !order.fulfilmentGroups.some((g) => g.sellerId === seller._id)) {
        res.status(403).json({ success: false, message: 'Access denied to this order.' });
        return;
      }
      res.json({
        success: true,
        order: {
          ...order,
          fulfilmentGroups: order.fulfilmentGroups.filter((g) => g.sellerId === seller._id),
        },
      });
      return;
    }
    res.json({ success: true, order });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load order details.' });
  }
});

ordersRouter.put('/:id/status', requireAuth, requireRole('seller', 'admin', 'customer'), async (req, res) => {
  try {
    const order = await db.findById<OrderDoc>('orders', req.params.id);
    if (!order) {
      res.status(404).json({ success: false, message: 'Order not found.' });
      return;
    }
    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: 'Invalid status value.' });
      return;
    }

    const updatedGroups = order.fulfilmentGroups.map((g) => ({
      ...g,
      statusHistory: [...g.statusHistory],
    }));
    const ts = new Date().toISOString();

    if (req.user!.role === 'customer') {
      if (order.userId !== req.user!._id || parsed.data.status !== 'Cancelled') {
        res.status(403).json({ success: false, message: 'Customers may only cancel their own pending orders.' });
        return;
      }
      if (order.overallStatus !== 'Pending') {
        res.status(400).json({ success: false, message: 'Only pending orders can be cancelled.' });
        return;
      }
      for (const g of updatedGroups) {
        if (g.status === 'Pending') {
          g.status = 'Cancelled';
          g.statusHistory.push({
            status: 'Cancelled',
            note: parsed.data.note || 'Cancelled by customer.',
            updatedAt: ts,
          });
          // Restock
          for (const it of g.items) {
            const prod = await db.findById<ProductDoc>('products', it.productId);
            if (prod) {
              await db.updateById<ProductDoc>('products', prod._id, {
                stock: prod.stock + it.quantity,
              });
            }
          }
        }
      }
    } else if (req.user!.role === 'seller') {
      const seller = await db.findOne<SellerDoc>('sellers', (s) => s.userId === req.user!._id);
      if (!seller) {
        res.status(404).json({ success: false, message: 'Seller profile not found.' });
        return;
      }
      const target = updatedGroups.find((g) => g.sellerId === seller._id);
      if (!target) {
        res.status(403).json({ success: false, message: 'You are not assigned to this order.' });
        return;
      }
      const prevStatus = target.status;
      target.status = parsed.data.status;
      target.statusHistory.push({
        status: parsed.data.status,
        note: parsed.data.note || `Updated by ${seller.businessName}.`,
        updatedAt: ts,
      });
      if (parsed.data.status === 'Cancelled' && prevStatus !== 'Cancelled') {
        for (const it of target.items) {
          const prod = await db.findById<ProductDoc>('products', it.productId);
          if (prod) {
            await db.updateById<ProductDoc>('products', prod._id, {
              stock: prod.stock + it.quantity,
            });
          }
        }
      }
    } else {
      // Admin can update specific seller group or all groups
      for (const g of updatedGroups) {
        if (!parsed.data.sellerId || g.sellerId === parsed.data.sellerId) {
          const prevStatus = g.status;
          g.status = parsed.data.status;
          g.statusHistory.push({
            status: parsed.data.status,
            note: parsed.data.note || 'Updated by administrator.',
            updatedAt: ts,
          });
          if (parsed.data.status === 'Cancelled' && prevStatus !== 'Cancelled') {
            for (const it of g.items) {
              const prod = await db.findById<ProductDoc>('products', it.productId);
              if (prod) {
                await db.updateById<ProductDoc>('products', prod._id, {
                  stock: prod.stock + it.quantity,
                });
              }
            }
          }
        }
      }
    }

    const overallStatus = deriveOverallStatus(updatedGroups);
    const updated = await db.updateById<OrderDoc>('orders', order._id, {
      fulfilmentGroups: updatedGroups,
      overallStatus,
    });

    await db.insert('notifications', {
      userId: order.userId,
      title: `Order ${order.orderNumber} updated`,
      message: `Status changed to ${parsed.data.status}.`,
      type: 'order',
      link: '/dashboard',
      isRead: false,
    });

    res.json({ success: true, order: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update order status.' });
  }
});
