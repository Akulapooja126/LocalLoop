# LocalLoop – AI-Powered Hyperlocal Multi-Category Marketplace

**"Discover Local. Support Local. Grow Together."**

LocalLoop is a full-stack hyperlocal multi-category marketplace connecting neighborhood buyers with independent local sellers, artisans, and small businesses. It includes role-based dashboards (Customer, Seller, Administrator), persistent multi-seller order management, interactive Leaflet/OpenStreetMap discovery, validated image uploads, and server-side Google Gemini AI tooling.

---

## 1. Project Overview

LocalLoop enables:
- **Customers** to discover products from nearby sellers, filter by category/price/location, manage carts and wishlists, check out with Cash on Delivery or clearly labeled Demo Payment, track order status groups, submit verified-purchase reviews, and send feedback.
- **Sellers** to register storefronts with coordinates, await admin approval, manage products and stock, upload product images, draft descriptions and category suggestions with Gemini AI, and fulfill orders.
- **Administrators** to manage users, approve/reject/suspend sellers, curate categories, remove inappropriate products, monitor orders, respond to feedback, and broadcast persistent notifications.

## 2. Problem Statement & Proposed Solution

Independent local makers often lack affordable discovery tools, hyperlocal mapping, and clean order workflows. LocalLoop brings together geospatial seller discovery, multi-seller cart splitting with price snapshots, verified reviews, and AI-assisted product merchandising in one unified web application.

## 3. Project Objectives

1. Provide end-to-end persistent workflows for customers, sellers, and administrators.
2. Calculate distances strictly from real GeoJSON coordinates without fabricating GPS data.
3. Keep all credentials, database connections, and Gemini API calls strictly on the server.
4. Start gracefully even when optional external credentials (`MONGODB_URI`, `CLOUDINARY_*`, `GEMINI_API_KEY`) are not yet configured, communicating active storage/AI status honestly.

## 4. Key Features

- **Marketplace Homepage**: Hero search with city/neighborhood input and browser GPS trigger, live DB-loaded categories, featured products, AI-ranked recommendations (with honest popularity fallback), nearby seller spotlight, popular goods, 3-step how-it-works overview, and seller CTA.
- **Product Catalog & Filtering**: Search by product/seller/tag, filter by category, price range, city/neighborhood, stock availability, and sort by newest, popular, price, rating, or distance.
- **Product Detail Page (PDP)**: Gallery, stock availability, seller card with real distance (only when user GPS coordinates are available), Add to Cart, Wishlist toggle, and verified-purchase customer reviews.
- **Shopping Cart & Checkout**: Slide-over cart drawer backed by server persistence and stock validation. Checkout supports saved addresses, free delivery threshold (₹999+), Cash on Delivery (COD), and a clearly labeled **Demo Payment (No Real Charge)** option.
- **Multi-Seller Order Splitting & Tracking**: Parent orders contain seller-specific fulfilment groups with immutable item price snapshots and status histories (`Pending`, `Confirmed`, `Processing`, `Shipped / Ready for Pickup`, `Delivered`, `Cancelled`).
- **Location-Based Discovery**: Browser Geolocation API, manual city/PIN entry, radius filter, and interactive **React Leaflet + OpenStreetMap** map/list views.
- **Gemini AI Integration**: Server-side `@google/genai` (`gemini-3.8-flash` default) powering product description generation, structured category suggestions, and personalized recommendations.
- **Feedback & Review System**: Separate product reviews (verified purchase required, duplicate-prevented) and seller reviews, plus categorized customer feedback with optional screenshot upload and admin responses.
- **Persistent Notifications**: Stored in the database for orders, status changes, seller approval updates, feedback responses, and admin announcements.

## 5. User Roles & Permissions

| Role | Access & Capabilities |
| :--- | :--- |
| **Customer** | Register/login, browse catalog, manage addresses/cart/wishlist, checkout, cancel own pending orders, submit verified product reviews, review sellers, submit feedback, read notifications. |
| **Seller** | Register business profile (pending approval), manage **own** products and stock after approval, upload images, use AI description/category tools, update **own** fulfilment groups in orders, edit **own** storefront profile. |
| **Administrator** | First-run setup (when no admin exists) or env-configured login. View live analytics, activate/deactivate users, approve/reject/suspend sellers, manage categories, delete products, update orders, respond to feedback, send announcements. |

## 6. Technology Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, React Router DOM, Axios, Lucide React, React Leaflet + Leaflet (OpenStreetMap).
- **Backend**: Node.js, Express 4, TypeScript (`tsx` in development), Zod validation, `bcryptjs` password hashing, `jsonwebtoken` JWT auth, Multer file uploads, `cors`, `express-rate-limit`.
- **Database**: MongoDB Atlas via Mongoose (13 schemas with `2dsphere` geospatial index on `Seller.location`). When `MONGODB_URI` is unset, the server falls back gracefully to an atomic persistent local JSON store at `data/localloop-db.json` so all workflows persist across restarts.
- **External Integrations**:
  - MongoDB Atlas (`MONGODB_URI`)
  - Cloudinary (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) — falls back to confined local `uploads/` folder when unset
  - Google Gemini API (`GEMINI_API_KEY`) via `@google/genai` Interactions API

## 7. System Architecture

The application runs as a single full-stack Express server (`server.ts`) listening on port `3000`:
- All REST endpoints are mounted under `/api/*`.
- In development, Vite runs in middleware mode inside Express.
- In production, Express serves the compiled SPA from `dist/`.
- Authentication uses JWT signed with `process.env.JWT_SECRET` (or an ephemeral random secret in memory if unset). Tokens are accepted via both `Authorization: Bearer` (held in React memory) and `HttpOnly; Secure; SameSite=None; Partitioned` session cookies with `Origin` / `X-Requested-With` CSRF protection on cookie-authenticated mutations.

## 8. Project Folder Structure

```text
├── server.ts                       # Express + Vite entry point & security middleware
├── server/
│   ├── config/env.ts               # Environment loading & integration flags
│   ├── middleware/auth.ts          # JWT verification, cookie/Bearer auth, RBAC guards
│   ├── models/mongooseModels.ts    # All 13 Mongoose schemas & indexes (incl. 2dsphere)
│   ├── routes/                     # Modular REST API routers
│   │   ├── admin.ts
│   │   ├── ai.ts
│   │   ├── auth.ts
│   │   ├── cart.ts
│   │   ├── categories.ts
│   │   ├── feedback.ts
│   │   ├── notifications.ts
│   │   ├── orders.ts
│   │   ├── products.ts
│   │   ├── reviews.ts
│   │   ├── sellers.ts
│   │   ├── uploads.ts
│   │   └── wishlist.ts
│   ├── services/
│   │   ├── db.ts                   # Dual-mode DB adapter (MongoDB Atlas / local JSON) & seed
│   │   ├── gemini.ts               # Server-side @google/genai client (gemini-3.8-flash)
│   │   ├── types.ts                # Shared backend collection interfaces
│   │   └── upload.ts               # Multer validation, Cloudinary upload & local disk fallback
│   └── utils/geo.ts                # Haversine distance, coordinate validation, URL/slug helpers
├── src/
│   ├── assets/images/              # Generated high-resolution marketplace imagery
│   ├── components/                 # Navbar, Footer, CartDrawer, ProductCard, SellerMap, ConfirmDialog, Toast
│   ├── context/                    # AuthContext, CartContext, LocationContext
│   ├── pages/                      # Home, Products, ProductDetail, Nearby, Sellers, SellerDetail,
│   │                               # Login, Register, SellerRegister, Checkout, Feedback,
│   │                               # CustomerDashboard, SellerDashboard, AdminDashboard
│   ├── services/api.ts             # Axios client with in-memory Bearer token & formatters
│   ├── App.tsx                     # React Router shell
│   ├── index.css                   # Tailwind v4 tokens & Leaflet CSS import
│   ├── main.tsx                    # Entry point
│   └── types.ts                    # Shared frontend domain types
├── .env.example                    # Environment template (no secrets)
├── index.html                      # Title, meta tags, Fraunces + DM Sans Google Fonts
├── metadata.json                   # AI Studio metadata
├── package.json                    # Scripts & dependencies
└── vite.config.ts                  # Vite configuration
```

## 9. Database Models (13 Collections)

Defined in `server/models/mongooseModels.ts`:
1. `User` (name, unique email, passwordHash, phone, role, isActive)
2. `Address` (userId ref, label, recipientName, phone, line1, line2, city, state, pincode, isDefault)
3. `Seller` (unique userId ref, businessName, slug, GeoJSON `location` with `2dsphere` index, approvalStatus, ratings)
4. `Category` (unique name, unique slug, description, isActive)
5. `Product` (sellerId ref, categoryId ref, name, description, price, stock, images, tags, isAvailable, isFeatured, ratingAvg, salesCount)
6. `Cart` (unique userId ref, items array of `{ productId, quantity }`)
7. `Order` (unique orderNumber, userId ref, shippingAddress snapshot, paymentMethod, paymentStatus, totals, overallStatus, seller `fulfilmentGroups` with price snapshots & statusHistory)
8. `Wishlist` (unique compound index `{ userId, productId }`)
9. `Review` (unique compound index `{ productId, userId }`, rating 1–5, comment)
10. `SellerReview` (unique compound index `{ sellerId, userId }`, rating 1–5, comment)
11. `Feedback` (userId ref, category, rating, subject, message, attachmentUrl, status, adminResponse)
12. `Notification` (userId ref, title, message, type, link, isRead)
13. `RecentlyViewed` (unique compound index `{ userId, productId }`, viewedAt)

## 10. REST API Documentation

### Health
- `GET /api/health` — Returns service status, active database mode, and integration configuration booleans.

### Authentication & Addresses
- `GET /api/auth/setup-status` — Reports whether an administrator account exists.
- `POST /api/auth/setup-admin` — One-time first-run administrator creation (locks once an admin exists).
- `POST /api/auth/register` — Register customer account.
- `POST /api/auth/login` — Authenticate customer, seller, or admin.
- `POST /api/auth/logout` — Clear session cookie.
- `GET /api/auth/me` — Current user profile, seller record (if seller), and unread notification count.
- `PUT /api/auth/profile` — Update name and phone.
- `GET /api/auth/addresses`, `POST /api/auth/addresses`, `PUT /api/auth/addresses/:id`, `DELETE /api/auth/addresses/:id` — Manage saved customer delivery addresses.

### Categories
- `GET /api/categories` — List all categories with active product counts.
- `POST /api/categories` *(admin)* — Create category.
- `PUT /api/categories/:id` *(admin)* — Update category.
- `DELETE /api/categories/:id` *(admin)* — Delete unused category.

### Sellers
- `POST /api/sellers/register` — Submit seller application (`approvalStatus: "pending"`).
- `GET /api/sellers` — List approved sellers (supports `?q=`, `?city=`, `?lat=`, `?lng=`).
- `GET /api/sellers/nearby` — Geospatial discovery (supports `?lat=`, `?lng=`, `?radiusKm=`, `?city=`, `?pincode=`).
- `GET /api/sellers/me` *(seller)* — Own seller profile.
- `PUT /api/sellers/profile` *(seller)* — Update own storefront details and GeoJSON coordinates.
- `GET /api/sellers/:id` — Public storefront details, products, and seller reviews.
- `POST /api/sellers/:id/reviews` *(auth)* — Create or update seller review.

### Products
- `GET /api/products` — Filter/search catalog (`?q=`, `?category=`, `?seller=`, `?city=`, `?pincode=`, `?minPrice=`, `?maxPrice=`, `?sort=`, `?inStock=`, `?featured=`, `?popular=`, `?lat=`, `?lng=`).
- `GET /api/products/mine` *(seller)* — Own product inventory.
- `GET /api/products/recently-viewed` *(auth)* — Recently viewed products.
- `GET /api/products/:id` — Product detail, seller info, distance (if coords provided), and reviews.
- `POST /api/products` *(approved seller)* — Create product.
- `PUT /api/products/:id` *(owner seller or admin)* — Update product.
- `DELETE /api/products/:id` *(owner seller or admin)* — Delete product.

### Cart & Wishlist
- `GET /api/cart`, `POST /api/cart`, `PUT /api/cart/:itemId`, `DELETE /api/cart/:itemId`, `DELETE /api/cart` — Persistent shopping cart with live stock validation.
- `GET /api/wishlist`, `POST /api/wishlist`, `DELETE /api/wishlist/:productId` — Saved wishlist management.

### Orders
- `POST /api/orders` *(auth)* — Validate stock, snapshot prices, group by seller, decrement stock, clear cart, notify customer & sellers.
- `GET /api/orders/my` *(auth)* — Customer order history.
- `GET /api/orders/seller` & `GET /api/seller/orders` *(seller)* — Seller fulfilment orders.
- `GET /api/orders/:id` *(owner customer, assigned seller, or admin)* — Single order detail.
- `PUT /api/orders/:id/status` *(seller/admin; customer may cancel own Pending order)* — Update status and auto-restock on cancellation.

### Reviews, Feedback & Notifications
- `GET /api/reviews/my` *(auth)*, `GET /api/reviews/:productId`, `POST /api/reviews` *(verified buyers only)*, `PUT /api/reviews/:id`, `DELETE /api/reviews/:id`.
- `POST /api/feedback` *(auth)*, `GET /api/feedback/my` *(auth)*, `GET /api/feedback/:id`, `PUT /api/feedback/:id`.
- `GET /api/admin/feedback`, `PUT /api/admin/feedback/:id`, `POST /api/admin/feedback/:id/respond`, `DELETE /api/admin/feedback/:id` *(admin)*.
- `GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all` *(auth)*.

### Administrator & Uploads
- `GET /api/admin/analytics`, `GET /api/admin/users`, `PUT /api/admin/users/:id/status`, `GET /api/admin/sellers`, `PUT /api/admin/sellers/:id/status`, `GET /api/admin/products`, `GET /api/admin/orders`, `POST /api/admin/announcements`.
- `POST /api/uploads/image`, `POST /api/uploads/images` *(auth, JPEG/PNG/WebP max 5MB)*.

### AI Endpoints
- `POST /api/ai/generate-description` *(seller/admin)* — Generates product descriptions using Gemini (`gemini-3.8-flash`). Returns honest HTTP error if `GEMINI_API_KEY` is missing or unavailable.
- `POST /api/ai/suggest-category` *(seller/admin)* — Returns structured JSON matching an active marketplace category from the database.
- `GET /api/ai/recommendations` — Ranks products from browsing history, wishlist, past orders, and popularity using Gemini, falling back transparently to rule-based scoring (`source: "rule-based"`) if unavailable.

## 11. Environment Variables

Copy `.env.example` to `.env`:

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `PORT` | Optional | HTTP port (default `3000`) |
| `MONGODB_URI` | Recommended | MongoDB Atlas connection string. Falls back to `data/localloop-db.json` if unset |
| `JWT_SECRET` | Recommended | Signing secret for JWT tokens (uses random ephemeral key in memory if unset) |
| `GEMINI_API_KEY` | For AI tools | Server-side Google Gemini API key |
| `AI_MODEL` | Optional | Gemini model alias (defaults to `gemini-3.8-flash`) |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Optional | Cloud image storage; falls back to local `uploads/` folder |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Optional | Seed initial admin account; if unset, use `/admin` first-run setup form |
| `APP_URL` / `CLIENT_URL` | Optional | Allowed CORS origins |
| `VITE_API_URL` | Optional | Client API base URL override (default `/api`) |

Never commit real secrets or API keys.

## 12. Local Setup & Running

```bash
npm install
cp .env.example .env
# Edit .env with any optional credentials (MONGODB_URI, GEMINI_API_KEY, etc.)
npm run dev
```

Build and type-check:
```bash
npm run lint
npm run build
```

Production start:
```bash
NODE_ENV=production npm start
```

## 13. Testing Each User Role

1. **Administrator**: Visit `/admin`. If no admin exists yet, complete the **First-Run Administrator Setup** form to create your admin credentials (or pre-set `ADMIN_EMAIL` & `ADMIN_PASSWORD`). Use this console to inspect real database analytics, active integrations, approve pending sellers, manage categories, and respond to feedback.
2. **Customer**: Register at `/register`. Browse `/products` and `/nearby`, add items to the cart, complete `/checkout` with Cash on Delivery or Demo Payment, track orders in `/dashboard`, cancel a pending order, submit verified-purchase reviews, and submit `/feedback`.
3. **Seller**: Register a business at `/seller/register` (optionally capture GPS). Sign into `/admin` to approve the seller, then return to `/seller` to publish products, upload images, test Gemini AI description/category tools, and advance order fulfilment statuses.

## 14. Known Limitations & Future Enhancements

- **No Live Payment Gateway**: Online payments are clearly labeled as **Demo Payment (No Real Charge)** alongside Cash on Delivery. Integrating Razorpay or Stripe webhooks is recommended before accepting real funds.
- **Email Delivery**: `EMAIL_SERVICE_API_KEY` is listed in `.env.example` for future transactional email integration; current alerts are delivered persistently inside the in-app Notifications system.
- **Database Fallback**: In environments without `MONGODB_URI`, the server persists to `data/localloop-db.json` (single-node only). Production multi-instance deployments should configure MongoDB Atlas.
- **Demo Seller Passwords**: Seeded showcase sellers are initialized with random cryptographic hashes so visitors cannot hijack them; test seller workflows by registering a new seller at `/seller/register`.

## 15. Conclusion

LocalLoop delivers a complete, secure, full-stack hyperlocal marketplace with real persistence, honest external-integration status handling, interactive OpenStreetMap discovery, role-separated dashboards, and server-side Gemini AI tooling.
