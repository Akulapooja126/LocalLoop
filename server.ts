import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { env, isCloudinaryConfigured, isGeminiConfigured } from './server/config/env.ts';
import { getDbMode, getDbStatusLabel, initDatabase } from './server/services/db.ts';
import { UPLOADS_DIR } from './server/services/upload.ts';
import { authRouter } from './server/routes/auth.ts';
import { categoriesRouter } from './server/routes/categories.ts';
import { sellersRouter } from './server/routes/sellers.ts';
import { productsRouter } from './server/routes/products.ts';
import { cartRouter } from './server/routes/cart.ts';
import { wishlistRouter } from './server/routes/wishlist.ts';
import { ordersRouter } from './server/routes/orders.ts';
import { reviewsRouter } from './server/routes/reviews.ts';
import { adminFeedbackRouter, feedbackRouter } from './server/routes/feedback.ts';
import { notificationsRouter } from './server/routes/notifications.ts';
import { adminRouter } from './server/routes/admin.ts';
import { aiRouter } from './server/routes/ai.ts';
import { uploadsRouter } from './server/routes/uploads.ts';

async function startServer() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);

  // Security headers (omits X-Frame-Options so AI Studio preview iframe works properly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self)');
    next();
  });

  // CORS restricted to configured origins and same-origin preview hosts
  const allowedOrigins = new Set<string>(
    [
      env.appUrl,
      env.clientUrl,
      'http://localhost:3000',
      'http://localhost:5173',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:5173',
    ].filter(Boolean)
  );
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || allowedOrigins.has(origin)) {
          cb(null, true);
          return;
        }
        try {
          const parsed = new URL(origin);
          if (parsed.hostname.endsWith('.run.app') || parsed.hostname === 'localhost') {
            cb(null, true);
            return;
          }
        } catch {
          // Reject malformed origin
        }
        cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Rate limiters
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many authentication attempts. Please try again later.' },
  });

  const aiLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'AI request rate limit reached. Please wait a moment.' },
  });

  // Health & integration status
  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      service: 'LocalLoop Marketplace API',
      databaseMode: getDbMode(),
      databaseLabel: getDbStatusLabel(),
      integrations: {
        gemini: isGeminiConfigured(),
        cloudinary: isCloudinaryConfigured(),
      },
    });
  });

  // Serve locally uploaded files safely (confined strictly inside UPLOADS_DIR)
  app.get('/uploads/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const resolved = path.resolve(UPLOADS_DIR, safeName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  // REST API routes
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/categories', categoriesRouter);
  app.use('/api/sellers', sellersRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/wishlist', wishlistRouter);
  app.use('/api/orders', ordersRouter);
  app.get('/api/seller/orders', (req, res, next) => {
    req.url = '/seller';
    ordersRouter(req, res, next);
  });
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/feedback', feedbackRouter);
  app.use('/api/admin/feedback', adminFeedbackRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/ai', aiLimiter, aiRouter);
  app.use('/api/uploads', uploadsRouter);

  // Unknown API route handler
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ success: false, message: 'API endpoint not found.' });
  });

  // Global error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[LocalLoop Error]', err instanceof Error ? err.message : err);
    if (res.headersSent) return;
    res.status(500).json({ success: false, message: 'An unexpected server error occurred.' });
  });

  // Mount Vite middleware in development, static dist in production
  if (env.isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`[LocalLoop] Server listening on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[LocalLoop] Fatal startup error:', err);
  process.exit(1);
});
