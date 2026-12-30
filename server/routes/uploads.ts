import { Router } from 'express';
import { requireAuth } from '../middleware/auth.ts';
import { imageUploadMiddleware, persistUploadedImage } from '../services/upload.ts';

export const uploadsRouter = Router();

uploadsRouter.post('/image', requireAuth, (req, res) => {
  imageUploadMiddleware.single('image')(req, res, async (err) => {
    if (err) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : 'Invalid image upload.',
      });
      return;
    }
    if (!req.file) {
      res.status(400).json({ success: false, message: 'Please attach an image file.' });
      return;
    }
    try {
      const result = await persistUploadedImage(req.file);
      res.status(201).json({
        success: true,
        url: result.url,
        storage: result.storage,
      });
    } catch {
      res.status(500).json({ success: false, message: 'Image upload failed on server.' });
    }
  });
});

uploadsRouter.post('/images', requireAuth, (req, res) => {
  imageUploadMiddleware.array('images', 5)(req, res, async (err) => {
    if (err) {
      res.status(400).json({
        success: false,
        message: err instanceof Error ? err.message : 'Invalid image upload.',
      });
      return;
    }
    const files = (req.files || []) as Express.Multer.File[];
    if (files.length === 0) {
      res.status(400).json({ success: false, message: 'Please attach at least one image file.' });
      return;
    }
    try {
      const uploaded = await Promise.all(files.map((f) => persistUploadedImage(f)));
      res.status(201).json({
        success: true,
        urls: uploaded.map((u) => u.url),
        storage: uploaded[0]?.storage || 'local',
      });
    } catch {
      res.status(500).json({ success: false, message: 'Image upload failed on server.' });
    }
  });
});
