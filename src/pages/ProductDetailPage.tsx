import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Heart, MapPin, Minus, Package, Plus, ShoppingBag, Star } from 'lucide-react';
import { api, extractErrorMessage, formatCurrency, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLocationContext } from '../context/LocationContext';
import { useToast } from '../components/Toast';
import type { Product, Review, Seller } from '../types';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { addToCart, toggleWishlist, wishlistIds } = useCart();
  const { location } = useLocationContext();
  const { notify } = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [seller, setSeller] = useState<Seller | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const loadProduct = async () => {
    if (!id) return;
    try {
      const qs =
        location.lat != null && location.lng != null
          ? `?lat=${location.lat}&lng=${location.lng}`
          : '';
      const { data } = await api.get(`/products/${id}${qs}`);
      if (data.success) {
        setProduct(data.product);
        setSeller(data.seller);
        setReviews(data.reviews || []);
      }
    } catch {
      setProduct(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProduct();
  }, [id, location.lat, location.lng]);

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setReviewBusy(true);
    try {
      await api.post('/reviews', { productId: id, rating, comment });
      setComment('');
      notify('Review submitted. Thank you!', 'success');
      await loadProduct();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not submit review.'), 'error');
    } finally {
      setReviewBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-sm text-neutral-500">
        Loading product details...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <p className="text-lg font-semibold text-[#242424]">Product not found</p>
        <Link to="/products" className="mt-4 inline-block text-sm font-medium text-[#176B45] underline">
          Back to catalog
        </Link>
      </div>
    );
  }

  const isSaved = wishlistIds.includes(product._id);
  const currentImage = product.images?.[activeImage] || '';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link to="/products" className="inline-flex items-center gap-1.5 text-sm text-neutral-600 hover:text-[#176B45]">
        <ArrowLeft className="w-4 h-4" /> Back to products
      </Link>

      {/* Contiguous Purchase Module */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#EFF4F0] border border-black/[0.06] flex items-center justify-center">
            {currentImage ? (
              <img
                src={currentImage}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center text-[#176B45]/70">
                <Package className="w-12 h-12 mx-auto mb-2" strokeWidth={1.5} />
                <p className="text-sm">{product.categoryName}</p>
              </div>
            )}
          </div>
          {product.images && product.images.length > 1 && (
            <div className="flex gap-3">
              {product.images.map((img, i) => (
                <button
                  key={img + i}
                  type="button"
                  onClick={() => setActiveImage(i)}
                  className={`w-20 h-16 rounded-lg overflow-hidden border-2 cursor-pointer ${
                    activeImage === i ? 'border-[#176B45]' : 'border-transparent'
                  }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl p-7 border border-black/[0.06] lg:sticky lg:top-24">
          <p className="text-xs text-neutral-500">
            {product.categoryName}
            {product.distanceKm != null ? ` · ${product.distanceKm} km away` : ''}
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-[#242424] leading-snug">
            {product.name}
          </h1>

          <div className="mt-3 flex items-baseline gap-4">
            <span className="text-2xl font-semibold text-[#242424] tabular-nums">
              {formatCurrency(product.price)}
            </span>
            <span className="text-xs font-medium text-[#176B45] tabular-nums">
              {product.stock > 0 ? `${product.stock} available in stock` : 'Out of stock'}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-2 text-xs text-neutral-600 tabular-nums">
            <Star className="w-4 h-4 text-[#F4A340]" fill={product.ratingCount > 0 ? '#F4A340' : 'none'} />
            <span>
              {product.ratingCount > 0
                ? `${product.ratingAvg.toFixed(1)} rating · ${product.ratingCount} review(s)`
                : 'No customer reviews yet'}
            </span>
          </div>

          <p className="mt-5 text-sm text-neutral-700 leading-relaxed">{product.description}</p>

          {seller && (
            <Link
              to={`/sellers/${seller._id}`}
              className="mt-5 block rounded-xl bg-[#F8FAF8] p-4 border border-black/[0.06] hover:border-[#176B45]/40 transition-colors"
            >
              <p className="text-xs text-neutral-500">Sold by local business</p>
              <p className="text-sm font-semibold text-[#242424] mt-0.5">{seller.businessName}</p>
              <p className="mt-1 text-xs text-neutral-600 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#176B45]" />
                {seller.neighborhood ? `${seller.neighborhood}, ` : ''}
                {seller.city} ({seller.pincode})
              </p>
            </Link>
          )}

          <div className="mt-6 flex items-center gap-3">
            <div className="inline-flex items-center border border-neutral-200 rounded-lg">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={qty <= 1}
                onClick={() => setQty((v) => Math.max(1, v - 1))}
                className="p-2.5 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-semibold tabular-nums">{qty}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={qty >= Math.max(1, product.stock)}
                onClick={() => setQty((v) => Math.min(Math.max(1, product.stock), v + 1))}
                className="p-2.5 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => addToCart(product._id, qty)}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-sm font-semibold bg-[#176B45] text-white hover:bg-[#125638] transition-colors disabled:opacity-45 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {product.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
            </button>

            <button
              type="button"
              aria-label={isSaved ? 'Remove from wishlist' : 'Add to wishlist'}
              onClick={() => toggleWishlist(product._id)}
              className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                isSaved
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-neutral-200 text-neutral-600 hover:border-[#176B45]'
              }`}
            >
              <Heart className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
            </button>
          </div>
          <p className="mt-3 text-xs text-neutral-500">
            Free local delivery on orders ₹999+. Cash on Delivery and clearly labeled Demo Payment available.
          </p>
        </div>
      </div>

      {/* Product Reviews */}
      <section className="mt-14 pt-10 border-t border-black/[0.07] grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5">
          <h2 className="text-2xl font-semibold text-[#242424]">Customer Reviews</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Reviews are limited to customers who have purchased this item.
          </p>

          {user ? (
            <form onSubmit={handleReview} className="mt-5 bg-white rounded-xl p-5 border border-black/[0.06] space-y-4">
              <div>
                <label htmlFor="product-rating" className="block text-xs font-medium text-neutral-600 mb-1">
                  Your rating
                </label>
                <select
                  id="product-rating"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm bg-white"
                >
                  <option value={5}>5 — Loved it</option>
                  <option value={4}>4 — Good quality</option>
                  <option value={3}>3 — As expected</option>
                  <option value={2}>2 — Needs improvement</option>
                  <option value={1}>1 — Poor</option>
                </select>
              </div>
              <div>
                <label htmlFor="product-review-comment" className="block text-xs font-medium text-neutral-600 mb-1">
                  Your review
                </label>
                <textarea
                  id="product-review-comment"
                  required
                  minLength={4}
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share product quality and experience..."
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={reviewBusy}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white hover:bg-[#125638] cursor-pointer disabled:opacity-60"
              >
                {reviewBusy ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-neutral-600">
              <Link to="/login" className="text-[#176B45] font-medium underline">Sign in</Link> after purchasing to write a review.
            </p>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <p className="text-sm text-neutral-500 py-8">No reviews yet. Be the first verified buyer to share feedback.</p>
          ) : (
            reviews.map((r) => (
              <div key={r._id} className="bg-white rounded-xl p-5 border border-black/[0.06]">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-[#242424]">{r.userName}</span>
                  <span className="text-xs text-neutral-500 tabular-nums">{formatDate(r.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs font-medium text-[#F4A340] tabular-nums">
                  {r.rating} / 5 stars
                </p>
                <p className="mt-2 text-sm text-neutral-700 leading-relaxed">{r.comment}</p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
