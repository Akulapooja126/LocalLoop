import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env, isMongoConfigured } from '../config/env.ts';
import { Models } from '../models/mongooseModels.ts';
import { slugify } from '../utils/geo.ts';
import type {
  CollectionName,
  DatabaseSnapshot,
  ProductDoc,
  SellerDoc,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'localloop-db.json');

type DbMode = 'mongodb' | 'local-json';
let activeMode: DbMode = 'local-json';
let memoryStore: DatabaseSnapshot | null = null;
let initPromise: Promise<void> | null = null;

function createId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function nowIso(): string {
  return new Date().toISOString();
}

function emptyDb(): DatabaseSnapshot {
  return {
    users: [],
    addresses: [],
    sellers: [],
    categories: [],
    products: [],
    carts: [],
    orders: [],
    wishlists: [],
    reviews: [],
    sellerReviews: [],
    feedback: [],
    notifications: [],
    recentlyViewed: [],
  };
}

function loadLocalFile(): DatabaseSnapshot {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const initial = emptyDb();
    saveLocalFile(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSnapshot>;
    return {
      ...emptyDb(),
      ...parsed,
    };
  } catch {
    const initial = emptyDb();
    saveLocalFile(initial);
    return initial;
  }
}

function saveLocalFile(snapshot: DatabaseSnapshot): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
}

function normalizeDoc<T>(doc: unknown): T {
  const obj = doc as Record<string, unknown>;
  const copy: Record<string, unknown> = { ...obj };
  if (copy._id != null) copy._id = String(copy._id);
  for (const key of ['userId', 'sellerId', 'categoryId', 'productId']) {
    if (copy[key] != null) copy[key] = String(copy[key]);
  }
  for (const key of ['createdAt', 'updatedAt', 'viewedAt', 'respondedAt']) {
    if (copy[key] instanceof Date) copy[key] = (copy[key] as Date).toISOString();
  }
  if (Array.isArray(copy.items)) {
    copy.items = copy.items.map((item) => {
      const it = item as Record<string, unknown>;
      return {
        ...it,
        ...(it._id != null ? { _id: String(it._id) } : {}),
        ...(it.productId != null ? { productId: String(it.productId) } : {}),
        ...(it.sellerId != null ? { sellerId: String(it.sellerId) } : {}),
      };
    });
  }
  if (Array.isArray(copy.fulfilmentGroups)) {
    copy.fulfilmentGroups = copy.fulfilmentGroups.map((group) => {
      const g = group as Record<string, unknown>;
      return {
        ...g,
        ...(g.sellerId != null ? { sellerId: String(g.sellerId) } : {}),
        items: Array.isArray(g.items)
          ? g.items.map((item) => {
              const it = item as Record<string, unknown>;
              return {
                ...it,
                ...(it.productId != null ? { productId: String(it.productId) } : {}),
                ...(it.sellerId != null ? { sellerId: String(it.sellerId) } : {}),
              };
            })
          : [],
        statusHistory: Array.isArray(g.statusHistory)
          ? g.statusHistory.map((h) => {
              const entry = h as Record<string, unknown>;
              return {
                ...entry,
                updatedAt:
                  entry.updatedAt instanceof Date
                    ? entry.updatedAt.toISOString()
                    : entry.updatedAt,
              };
            })
          : [],
      };
    });
  }
  delete copy.__v;
  return copy as T;
}

const MODEL_MAP: Record<CollectionName, mongoose.Model<any>> = {
  users: Models.User,
  addresses: Models.Address,
  sellers: Models.Seller,
  categories: Models.Category,
  products: Models.Product,
  carts: Models.Cart,
  orders: Models.Order,
  wishlists: Models.Wishlist,
  reviews: Models.Review,
  sellerReviews: Models.SellerReview,
  feedback: Models.Feedback,
  notifications: Models.Notification,
  recentlyViewed: Models.RecentlyViewed,
};

export function getDbMode(): DbMode {
  return activeMode;
}

export function getDbStatusLabel(): string {
  return activeMode === 'mongodb'
    ? 'MongoDB Atlas Connected'
    : 'Local Persistent Store (Set MONGODB_URI for MongoDB Atlas)';
}

export async function initDatabase(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    if (isMongoConfigured()) {
      try {
        await mongoose.connect(env.mongodbUri, {
          serverSelectionTimeoutMS: 6000,
        });
        activeMode = 'mongodb';
        console.log('[LocalLoop DB] Connected to MongoDB Atlas.');
      } catch (err) {
        activeMode = 'local-json';
        console.warn(
          '[LocalLoop DB] Could not connect to MONGODB_URI; falling back to persistent local JSON store.',
          err instanceof Error ? err.message : err
        );
        memoryStore = loadLocalFile();
      }
    } else {
      activeMode = 'local-json';
      console.log(
        '[LocalLoop DB] MONGODB_URI not configured; using persistent local store at data/localloop-db.json.'
      );
      memoryStore = loadLocalFile();
    }

    await seedInitialData();
  })();
  return initPromise;
}

function getStore(): DatabaseSnapshot {
  if (!memoryStore) {
    memoryStore = loadLocalFile();
  }
  return memoryStore;
}

function commitStore(): void {
  if (activeMode === 'local-json' && memoryStore) {
    saveLocalFile(memoryStore);
  }
}

export const db = {
  newId: createId,

  async findAll<T = any>(
    collection: CollectionName,
    predicate?: (doc: T) => boolean
  ): Promise<T[]> {
    if (activeMode === 'mongodb') {
      const docs = await MODEL_MAP[collection].find({}).lean();
      const normalized = docs.map((d) => normalizeDoc<T>(d));
      return predicate ? normalized.filter(predicate) : normalized;
    }
    const items = getStore()[collection] as unknown as T[];
    return predicate ? items.filter(predicate).map((x) => ({ ...x })) : items.map((x) => ({ ...x }));
  },

  async findById<T = any>(collection: CollectionName, id: string): Promise<T | null> {
    if (!id) return null;
    if (activeMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await MODEL_MAP[collection].findById(id).lean();
      return doc ? normalizeDoc<T>(doc) : null;
    }
    const found = (getStore()[collection] as any[]).find((d) => d._id === id);
    return found ? ({ ...found } as T) : null;
  },

  async findOne<T = any>(
    collection: CollectionName,
    predicate: (doc: T) => boolean
  ): Promise<T | null> {
    const all = await this.findAll<T>(collection);
    return all.find(predicate) ?? null;
  },

  async insert<T = any>(
    collection: CollectionName,
    data: Partial<Omit<T, '_id' | 'createdAt' | 'updatedAt'>> & Record<string, any>
  ): Promise<T> {
    if (activeMode === 'mongodb') {
      const payload = { ...data } as Record<string, unknown>;
      if (payload._id && !mongoose.Types.ObjectId.isValid(String(payload._id))) {
        delete payload._id;
      }
      const created = await MODEL_MAP[collection].create(payload);
      return normalizeDoc<T>(created.toObject());
    }
    const ts = nowIso();
    const doc = {
      ...data,
      _id: data._id || createId(),
      createdAt: ts,
      updatedAt: ts,
    } as unknown as T;
    (getStore()[collection] as any[]).push(doc);
    commitStore();
    return { ...doc };
  },

  async updateById<T = any>(
    collection: CollectionName,
    id: string,
    patch: Partial<T>
  ): Promise<T | null> {
    if (!id) return null;
    if (activeMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const updated = await MODEL_MAP[collection]
        .findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true })
        .lean();
      return updated ? normalizeDoc<T>(updated) : null;
    }
    const list = getStore()[collection] as any[];
    const idx = list.findIndex((d) => d._id === id);
    if (idx === -1) return null;
    list[idx] = {
      ...list[idx],
      ...patch,
      _id: list[idx]._id,
      updatedAt: nowIso(),
    };
    commitStore();
    return { ...list[idx] } as T;
  },

  async deleteById(collection: CollectionName, id: string): Promise<boolean> {
    if (!id) return false;
    if (activeMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      const res = await MODEL_MAP[collection].findByIdAndDelete(id);
      return Boolean(res);
    }
    const list = getStore()[collection] as any[];
    const idx = list.findIndex((d) => d._id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    commitStore();
    return true;
  },

  async deleteMany<T = any>(
    collection: CollectionName,
    predicate: (doc: T) => boolean
  ): Promise<number> {
    const items = await this.findAll<T>(collection, predicate);
    let count = 0;
    for (const item of items) {
      const id = (item as any)._id;
      if (id && (await this.deleteById(collection, id))) count++;
    }
    return count;
  },

  async count<T = any>(
    collection: CollectionName,
    predicate?: (doc: T) => boolean
  ): Promise<number> {
    const all = await this.findAll<T>(collection, predicate);
    return all.length;
  },
};

export async function recalculateProductRating(productId: string): Promise<void> {
  const reviews = await db.findAll<any>('reviews', (r) => r.productId === productId);
  const count = reviews.length;
  const avg =
    count === 0
      ? 0
      : Math.round((reviews.reduce((sum, r) => sum + Number(r.rating), 0) / count) * 10) / 10;
  await db.updateById<ProductDoc>('products', productId, {
    ratingAvg: avg,
    ratingCount: count,
  });
}

export async function recalculateSellerRating(sellerId: string): Promise<void> {
  const reviews = await db.findAll<any>('sellerReviews', (r) => r.sellerId === sellerId);
  const count = reviews.length;
  const avg =
    count === 0
      ? 0
      : Math.round((reviews.reduce((sum, r) => sum + Number(r.rating), 0) / count) * 10) / 10;
  await db.updateById<SellerDoc>('sellers', sellerId, {
    ratingAvg: avg,
    ratingCount: count,
  });
}

const DEFAULT_CATEGORIES = [
  {
    name: 'Food & Groceries',
    description: 'Small-batch honey, baked goods, organic pantry staples, and farm produce.',
  },
  {
    name: 'Clothing & Fashion',
    description: 'Handwoven textiles, linen apparel, scarves, and independent neighborhood labels.',
  },
  {
    name: 'Jewellery & Accessories',
    description: 'Artisanal brass, silver, terracotta jewellery, and handmade accessories.',
  },
  {
    name: 'Home & Decor',
    description: 'Wheel-thrown ceramics, table linens, candles, and calm interior accents.',
  },
  {
    name: 'Beauty & Handmade',
    description: 'Cold-process botanical soaps, herbal balms, and small-batch skincare.',
  },
  {
    name: 'Art & Stationery',
    description: 'Original prints, hand-bound notebooks, calligraphy supplies, and illustration.',
  },
  {
    name: 'Handicrafts',
    description: 'Traditional woven baskets, carved wood pieces, and regional craftwork.',
  },
  {
    name: 'Gifts & Lifestyle',
    description: 'Curated local gift boxes, reusable lifestyle essentials, and thoughtful keepsakes.',
  },
  {
    name: 'Other Local Products',
    description: 'Unique neighborhood goods that sit outside our primary departments.',
  },
];

async function seedInitialData(): Promise<void> {
  // 1. Optional env-configured Administrator account
  if (env.adminEmail && env.adminPassword) {
    const existingAdmin = await db.findOne<any>(
      'users',
      (u) => u.email.toLowerCase() === env.adminEmail
    );
    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash(env.adminPassword, 10);
      await db.insert('users', {
        name: 'Marketplace Administrator',
        email: env.adminEmail,
        passwordHash,
        phone: '',
        role: 'admin',
        isActive: true,
      });
    }
  }

  // 2. Seed Categories if empty
  const existingCategories = await db.findAll<any>('categories');
  const categoryByName = new Map<string, string>();
  if (existingCategories.length === 0) {
    for (const cat of DEFAULT_CATEGORIES) {
      const created = await db.insert<any>('categories', {
        name: cat.name,
        slug: slugify(cat.name),
        description: cat.description,
        isActive: true,
      });
      categoryByName.set(cat.name, created._id);
    }
  } else {
    for (const cat of existingCategories) {
      categoryByName.set(cat.name, cat._id);
    }
  }

  // 3. Seed realistic local sellers & products if catalog is empty
  const existingSellers = await db.findAll<any>('sellers');
  if (existingSellers.length > 0) return;

  const sellersSeed = [
    {
      ownerName: 'Ananya Rao',
      email: 'aranya.pantry@localloop.local',
      businessName: 'Aranya Pantry & Apiary',
      description:
        'Single-origin raw forest honey, cold-pressed oils, and stone-milled grains sourced from family farms within 80 km.',
      contactPhone: '+91 98450 21104',
      address: '42 12th Main Road, Indiranagar',
      neighborhood: 'Indiranagar',
      city: 'Bengaluru',
      pincode: '560038',
      lng: 77.6408,
      lat: 12.9719,
      categories: ['Food & Groceries', 'Gifts & Lifestyle'],
      image: '/src/assets/images/product_organic_honey_1798608582621.jpg',
    },
    {
      ownerName: 'Meera Kulkarni',
      email: 'kora.loom@localloop.local',
      businessName: 'Kora Loom Studio',
      description:
        'Handwoven organic cotton-linen garments, stoles, and home textiles dyed with indigo, madder, and pomegranate rind.',
      contactPhone: '+91 98450 38821',
      address: '18 80 Feet Road, Koramangala 4th Block',
      neighborhood: 'Koramangala',
      city: 'Bengaluru',
      pincode: '560034',
      lng: 77.6245,
      lat: 12.9352,
      categories: ['Clothing & Fashion', 'Handicrafts'],
      image: '/src/assets/images/product_handloom_linen_1798608581519.jpg',
    },
    {
      ownerName: 'Rohan Deshmukh',
      email: 'kiln.clay@localloop.local',
      businessName: 'Kiln & Courtyard Ceramics',
      description:
        'Wheel-thrown stoneware vases, mugs, and serving bowls finished in matte ash and iron-speckled glazes.',
      contactPhone: '+91 98450 47290',
      address: '9 3rd Block East, Jayanagar',
      neighborhood: 'Jayanagar',
      city: 'Bengaluru',
      pincode: '560011',
      lng: 77.5838,
      lat: 12.9279,
      categories: ['Home & Decor', 'Art & Stationery'],
      image: '/src/assets/images/product_ceramic_vase_1798608581894.jpg',
    },
    {
      ownerName: 'Kavya Nair',
      email: 'tara.brass@localloop.local',
      businessName: 'Tara Metalworks',
      description:
        'Small-batch hammered brass and sterling jewellery handcrafted in a sunlit workshop in Malleswaram.',
      contactPhone: '+91 98450 61205',
      address: '114 Sampige Road, Malleswaram',
      neighborhood: 'Malleswaram',
      city: 'Bengaluru',
      pincode: '560003',
      lng: 77.5681,
      lat: 13.0031,
      categories: ['Jewellery & Accessories', 'Gifts & Lifestyle'],
      image: '/src/assets/images/product_brass_jewellery_1798608581626.jpg',
    },
    {
      ownerName: 'Priya Menon',
      email: 'verbena.botanicals@localloop.local',
      businessName: 'Verbena Botanicals',
      description:
        'Cold-process herbal soaps, whipped shea balms, and small-batch essential oil blends made without synthetic fragrance.',
      contactPhone: '+91 98450 75540',
      address: '77 ITPL Main Road, Whitefield',
      neighborhood: 'Whitefield',
      city: 'Bengaluru',
      pincode: '560066',
      lng: 77.7499,
      lat: 12.9698,
      categories: ['Beauty & Handmade', 'Other Local Products'],
      image: '/src/assets/images/product_herbal_soap_1798608584042.jpg',
    },
  ];

  const createdSellers: Record<string, SellerDoc> = {};

  for (const s of sellersSeed) {
    // Non-guessable random password hash for seeded catalog storefronts (users can register their own accounts)
    const randomPass = crypto.randomBytes(24).toString('hex');
    const passwordHash = await bcrypt.hash(randomPass, 10);
    const user = await db.insert<any>('users', {
      name: s.ownerName,
      email: s.email,
      passwordHash,
      phone: s.contactPhone,
      role: 'seller',
      isActive: true,
    });

    const seller = await db.insert<SellerDoc>('sellers', {
      userId: user._id,
      businessName: s.businessName,
      slug: slugify(s.businessName),
      description: s.description,
      contactEmail: s.email,
      contactPhone: s.contactPhone,
      address: s.address,
      neighborhood: s.neighborhood,
      city: s.city,
      pincode: s.pincode,
      location: {
        type: 'Point',
        coordinates: [s.lng, s.lat],
      },
      businessImages: [s.image],
      categories: s.categories,
      approvalStatus: 'approved',
      rejectionReason: '',
      ratingAvg: 0,
      ratingCount: 0,
    });

    createdSellers[s.businessName] = seller;
  }

  const productsSeed = [
    {
      seller: 'Aranya Pantry & Apiary',
      category: 'Food & Groceries',
      name: 'Wildflower Raw Forest Honey (500g)',
      description:
        'Unheated, unfiltered wildflower honey harvested from Western Ghats apiaries. Packed in reusable glass jars with rich floral notes and natural pollen.',
      price: 540,
      stock: 28,
      images: ['/src/assets/images/product_organic_honey_1798608582621.jpg'],
      isFeatured: true,
      tags: ['raw honey', 'organic', 'farm direct', 'pantry'],
      salesCount: 46,
    },
    {
      seller: 'Aranya Pantry & Apiary',
      category: 'Gifts & Lifestyle',
      name: 'Morning Pantry Tasting Box',
      description:
        'A curated neighborhood gift box featuring a mini jar of wildflower honey, wooden dipper, and chamomile herbal infusion.',
      price: 890,
      stock: 14,
      images: ['/src/assets/images/product_organic_honey_1798608582621.jpg'],
      isFeatured: false,
      tags: ['gift box', 'honey', 'chamomile', 'local'],
      salesCount: 19,
    },
    {
      seller: 'Kora Loom Studio',
      category: 'Clothing & Fashion',
      name: 'Sage Handwoven Cotton-Linen Stole',
      description:
        'Woven on wooden pit looms using breathable unbleached cotton and sage-dyed linen. Finished with hand-knotted tassels for everyday wear.',
      price: 1450,
      stock: 16,
      images: ['/src/assets/images/product_handloom_linen_1798608581519.jpg'],
      isFeatured: true,
      tags: ['handloom', 'linen', 'cotton', 'scarf'],
      salesCount: 34,
    },
    {
      seller: 'Kora Loom Studio',
      category: 'Handicrafts',
      name: 'Herringbone Loom Table Runner',
      description:
        'Heavyweight herringbone weave table runner crafted by independent weavers in natural ecru and muted botanical green.',
      price: 1180,
      stock: 11,
      images: ['/src/assets/images/product_handloom_linen_1798608581519.jpg'],
      isFeatured: false,
      tags: ['weaving', 'table runner', 'handicraft', 'eco'],
      salesCount: 22,
    },
    {
      seller: 'Kiln & Courtyard Ceramics',
      category: 'Home & Decor',
      name: 'Speckled Stoneware Bud Vase',
      description:
        'Wheel-thrown stoneware vase fired to cone 6 with a warm matte speckled glaze. Waterproof interior suited for fresh or dried stems.',
      price: 1290,
      stock: 12,
      images: ['/src/assets/images/product_ceramic_vase_1798608581894.jpg'],
      isFeatured: true,
      tags: ['ceramic', 'stoneware', 'vase', 'decor'],
      salesCount: 41,
    },
    {
      seller: 'Kiln & Courtyard Ceramics',
      category: 'Art & Stationery',
      name: 'Wheel-Thrown Desk Brush Holder',
      description:
        'Minimalist studio vessel designed to hold paintbrushes, fountain pens, or botanical clippings on creative desks.',
      price: 760,
      stock: 20,
      images: ['/src/assets/images/product_ceramic_vase_1798608581894.jpg'],
      isFeatured: false,
      tags: ['stationery', 'desk', 'pottery', 'minimal'],
      salesCount: 15,
    },
    {
      seller: 'Tara Metalworks',
      category: 'Jewellery & Accessories',
      name: 'Hammered Antique Brass Drop Earrings',
      description:
        'Lightweight hand-forged brass earrings with subtle hammered texture and hypoallergenic sterling ear wires.',
      price: 920,
      stock: 22,
      images: ['/src/assets/images/product_brass_jewellery_1798608581626.jpg'],
      isFeatured: true,
      tags: ['brass', 'earrings', 'handmade', 'jewellery'],
      salesCount: 52,
    },
    {
      seller: 'Tara Metalworks',
      category: 'Jewellery & Accessories',
      name: 'Geometric Origami Brass Pendant',
      description:
        'Hand-cut folded brass geometric pendant suspended on an 18-inch fine antique chain. Ships in a reusable cotton pouch.',
      price: 1150,
      stock: 18,
      images: ['/src/assets/images/product_brass_jewellery_1798608581626.jpg'],
      isFeatured: false,
      tags: ['necklace', 'pendant', 'geometric', 'brass'],
      salesCount: 29,
    },
    {
      seller: 'Verbena Botanicals',
      category: 'Beauty & Handmade',
      name: 'Oat & Rosemary Cold-Process Soap Trio',
      description:
        'Gentle olive and coconut oil soaps cured for six weeks, topped with colloidal oats and garden rosemary sprigs.',
      price: 680,
      stock: 35,
      images: ['/src/assets/images/product_herbal_soap_1798608584042.jpg'],
      isFeatured: true,
      tags: ['soap', 'botanical', 'oat', 'rosemary'],
      salesCount: 61,
    },
    {
      seller: 'Verbena Botanicals',
      category: 'Beauty & Handmade',
      name: 'Calendula & Shea Repair Balm (60g)',
      description:
        'Rich multi-purpose botanical balm infused with solar-macerated calendula petals and unrefined shea butter in amber glass.',
      price: 490,
      stock: 24,
      images: ['/src/assets/images/product_herbal_soap_1798608584042.jpg'],
      isFeatured: false,
      tags: ['balm', 'skincare', 'calendula', 'natural'],
      salesCount: 37,
    },
    {
      seller: 'Kiln & Courtyard Ceramics',
      category: 'Other Local Products',
      name: 'Studio Refillable Match Striker',
      description:
        'Compact stoneware vessel with textured base for long wooden matches, ideal beside beeswax candles.',
      price: 640,
      stock: 19,
      images: [],
      isFeatured: false,
      tags: ['home', 'stoneware', 'local craft'],
      salesCount: 11,
    },
    {
      seller: 'Kora Loom Studio',
      category: 'Clothing & Fashion',
      name: 'Unbleached Linen Market Tote',
      description:
        'Sturdy wide-strap woven market bag built for weekend farmers markets and daily neighborhood errands.',
      price: 820,
      stock: 30,
      images: ['/src/assets/images/product_handloom_linen_1798608581519.jpg'],
      isFeatured: false,
      tags: ['tote', 'linen', 'market bag', 'reusable'],
      salesCount: 28,
    },
  ];

  const createdProducts: ProductDoc[] = [];
  for (const p of productsSeed) {
    const seller = createdSellers[p.seller];
    const categoryId = categoryByName.get(p.category) || existingCategories[0]?._id;
    if (!seller || !categoryId) continue;
    const prod = await db.insert<ProductDoc>('products', {
      sellerId: seller._id,
      categoryId,
      name: p.name,
      description: p.description,
      price: p.price,
      stock: p.stock,
      images: p.images,
      isAvailable: true,
      isFeatured: p.isFeatured,
      tags: p.tags,
      ratingAvg: 0,
      ratingCount: 0,
      salesCount: p.salesCount,
    });
    createdProducts.push(prod);
  }

  // Seed one sample customer reviewer profile so product & seller cards show authentic verified reviews
  const reviewerHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
  const reviewer = await db.insert<any>('users', {
    name: 'Siddharth Iyer',
    email: 'siddharth.neighbor@localloop.local',
    passwordHash: reviewerHash,
    phone: '',
    role: 'customer',
    isActive: true,
  });

  if (createdProducts.length >= 4) {
    const sampleReviews = [
      {
        product: createdProducts[0],
        rating: 5,
        comment:
          'Rich aroma and genuinely raw texture. Picked it up the same afternoon from Indiranagar.',
      },
      {
        product: createdProducts[2],
        rating: 5,
        comment:
          'Soft drape and subtle sage hue. Looks even better in natural daylight than the photos.',
      },
      {
        product: createdProducts[4],
        rating: 4,
        comment:
          'Lovely weight and glaze finish. Holds dried eucalyptus stems nicely on our hallway shelf.',
      },
      {
        product: createdProducts[6],
        rating: 5,
        comment:
          'Very light on the ears and thoughtfully packed in a cloth pouch.',
      },
      {
        product: createdProducts[8],
        rating: 5,
        comment:
          'Gentle lather with a fresh herbal scent. My second time ordering from Verbena.',
      },
    ];

    for (const r of sampleReviews) {
      await db.insert('reviews', {
        productId: r.product._id,
        userId: reviewer._id,
        userName: reviewer.name,
        rating: r.rating,
        comment: r.comment,
      });
      await recalculateProductRating(r.product._id);
    }

    for (const seller of Object.values(createdSellers)) {
      await db.insert('sellerReviews', {
        sellerId: seller._id,
        userId: reviewer._id,
        userName: reviewer.name,
        rating: 5,
        comment: 'Warm communication, honest product quality, and smooth local pickup.',
      });
      await recalculateSellerRating(seller._id);
    }
  }
}
