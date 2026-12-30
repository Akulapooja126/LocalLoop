export type UserRole = 'customer' | 'seller' | 'admin';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped / Ready for Pickup'
  | 'Delivered'
  | 'Cancelled';

export type FeedbackCategory =
  | 'Website issue'
  | 'Product issue'
  | 'Seller issue'
  | 'Order issue'
  | 'Payment issue'
  | 'Feature request'
  | 'General feedback';

export type FeedbackStatus = 'Pending' | 'In Review' | 'Resolved' | 'Rejected';

export type SellerApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface UserDoc {
  _id: string;
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddressDoc {
  _id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SellerDoc {
  _id: string;
  userId: string;
  businessName: string;
  slug: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  neighborhood: string;
  city: string;
  pincode: string;
  location: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  businessImages: string[];
  categories: string[];
  approvalStatus: SellerApprovalStatus;
  rejectionReason: string;
  ratingAvg: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryDoc {
  _id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDoc {
  _id: string;
  sellerId: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  images: string[];
  isAvailable: boolean;
  isFeatured: boolean;
  tags: string[];
  ratingAvg: number;
  ratingCount: number;
  salesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CartItemDoc {
  _id: string;
  productId: string;
  quantity: number;
}

export interface CartDoc {
  _id: string;
  userId: string;
  items: CartItemDoc[];
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemSnapshot {
  productId: string;
  sellerId: string;
  nameSnapshot: string;
  priceSnapshot: number;
  imageSnapshot: string;
  quantity: number;
  lineTotal: number;
}

export interface SellerFulfilmentGroup {
  sellerId: string;
  sellerName: string;
  subtotal: number;
  status: OrderStatus;
  statusHistory: Array<{ status: OrderStatus; note: string; updatedAt: string }>;
  items: OrderItemSnapshot[];
}

export interface OrderDoc {
  _id: string;
  orderNumber: string;
  userId: string;
  shippingAddress: {
    label: string;
    recipientName: string;
    phone: string;
    line1: string;
    line2: string;
    city: string;
    state: string;
    pincode: string;
  };
  paymentMethod: 'COD' | 'DEMO_PAYMENT';
  paymentStatus: 'Pending on Delivery' | 'Demo Verified (No Real Charge)' | 'Refunded';
  subtotal: number;
  deliveryFee: number;
  total: number;
  overallStatus: OrderStatus;
  fulfilmentGroups: SellerFulfilmentGroup[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WishlistDoc {
  _id: string;
  userId: string;
  productId: string;
  createdAt: string;
}

export interface ReviewDoc {
  _id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface SellerReviewDoc {
  _id: string;
  sellerId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackDoc {
  _id: string;
  userId: string;
  userName: string;
  userEmail: string;
  category: FeedbackCategory;
  rating: number;
  subject: string;
  message: string;
  attachmentUrl: string;
  status: FeedbackStatus;
  adminResponse: string;
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationDoc {
  _id: string;
  userId: string;
  title: string;
  message: string;
  type: 'order' | 'seller' | 'feedback' | 'announcement';
  link: string;
  isRead: boolean;
  createdAt: string;
}

export interface RecentlyViewedDoc {
  _id: string;
  userId: string;
  productId: string;
  viewedAt: string;
}

export interface DatabaseSnapshot {
  users: UserDoc[];
  addresses: AddressDoc[];
  sellers: SellerDoc[];
  categories: CategoryDoc[];
  products: ProductDoc[];
  carts: CartDoc[];
  orders: OrderDoc[];
  wishlists: WishlistDoc[];
  reviews: ReviewDoc[];
  sellerReviews: SellerReviewDoc[];
  feedback: FeedbackDoc[];
  notifications: NotificationDoc[];
  recentlyViewed: RecentlyViewedDoc[];
}

export type CollectionName = keyof DatabaseSnapshot;
