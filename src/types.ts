export type UserRole = 'customer' | 'seller' | 'admin';

export interface User {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt?: string;
}

export interface Address {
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
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  productCount?: number;
}

export interface Seller {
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
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'suspended';
  rejectionReason: string;
  ratingAvg: number;
  ratingCount: number;
  distanceKm?: number | null;
  productCount?: number;
  createdAt?: string;
}

export interface Product {
  _id: string;
  sellerId: string;
  categoryId: string;
  categoryName?: string;
  sellerName?: string;
  sellerCity?: string;
  sellerNeighborhood?: string;
  sellerPincode?: string;
  sellerApprovalStatus?: string;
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
  distanceKm?: number | null;
  createdAt?: string;
}

export interface CartItem {
  _id: string;
  productId: string;
  quantity: number;
  name: string;
  price: number;
  stock: number;
  isAvailable: boolean;
  image: string;
  sellerId: string;
  sellerName: string;
  lineTotal: number;
}

export interface Cart {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped / Ready for Pickup'
  | 'Delivered'
  | 'Cancelled';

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

export interface Order {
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
  paymentStatus: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  overallStatus: OrderStatus;
  fulfilmentGroups: SellerFulfilmentGroup[];
  notes: string;
  createdAt: string;
}

export interface SellerOrderView {
  _id: string;
  orderNumber: string;
  createdAt: string;
  paymentMethod: string;
  paymentStatus: string;
  customerName: string;
  customerPhone: string;
  deliveryCity: string;
  deliveryPincode: string;
  deliveryLine1: string;
  fulfilmentGroup: SellerFulfilmentGroup;
}

export interface Review {
  _id: string;
  productId?: string;
  sellerId?: string;
  productName?: string;
  productImage?: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface FeedbackItem {
  _id: string;
  userId: string;
  userName: string;
  userEmail: string;
  category: string;
  rating: number;
  subject: string;
  message: string;
  attachmentUrl: string;
  status: 'Pending' | 'In Review' | 'Resolved' | 'Rejected';
  adminResponse: string;
  respondedAt?: string;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  userId: string;
  title: string;
  message: string;
  type: 'order' | 'seller' | 'feedback' | 'announcement';
  link: string;
  isRead: boolean;
  createdAt: string;
}
