import crypto from 'node:crypto';
import 'dotenv/config';

const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');

const DEFAULT_AI_MODEL = 'gemini-3.8-flash';
const RETIRED_MODELS = new Set([
  'gemini-2.5-flash',
  'models/gemini-2.5-flash',
  'gemini-2.0-flash',
  'models/gemini-2.0-flash',
  'gemini-1.5-flash',
  'models/gemini-1.5-flash',
  'gemini-1.5-pro',
  'models/gemini-1.5-pro',
]);

function resolveAiModel(raw?: string): string {
  const cleaned = (raw || '').trim().replace(/^models\//, '');
  if (!cleaned || RETIRED_MODELS.has(cleaned) || RETIRED_MODELS.has((raw || '').trim())) {
    return DEFAULT_AI_MODEL;
  }
  return cleaned;
}

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  appUrl: process.env.APP_URL || '',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim() || ephemeralJwtSecret,
  hasConfiguredJwtSecret: Boolean((process.env.JWT_SECRET || '').trim()),
  geminiApiKey: (process.env.GEMINI_API_KEY || process.env.AI_API_KEY || '').trim(),
  aiModel: resolveAiModel(process.env.AI_MODEL),
  cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
  cloudinaryApiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
  cloudinaryApiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: (process.env.ADMIN_PASSWORD || '').trim(),
};

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret
  );
}

export function isGeminiConfigured(): boolean {
  return Boolean(env.geminiApiKey);
}

export function isMongoConfigured(): boolean {
  return Boolean(env.mongodbUri);
}
