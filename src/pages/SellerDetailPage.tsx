import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Phone, Star } from 'lucide-react';
import { api, extractErrorMessage, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLocationContext } from '../context/LocationContext';
import { useToast } from '../components/Toast';
import { ProductCard } from '../components/ProductCard';
import type { Product, Review, Seller } from '../types';

export function SellerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { location } = useLocationContext();
  const { notify } = useToast();

  const [seller, setSeller] = useState<Seller | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    if (!id) return;
    try {
      const qs =
        location.lat != null && location.lng != null
          ? `?lat=${location.lat}&lng=${location.lng}`
          : '';
      const { data } = await api.get(`/sellers/${id}${qs}`);
      if (data.success) {
        setSeller(data.seller);
        setProducts(
          (data.products || []).map((p: Product) => ({
            ...p,
            sellerName: data.seller.businessName,
            sellerCity: data.seller.city,
            sellerNeighborhood: data.seller.neighborhood,
          }))
        );
        setReviews(data.reviews || []);
      }
    } catch {
      setSeller(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [id, location.lat, location.lng]);

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSubmitting(true);
    try {
      await api.post(`/sellers/${id}/reviews`, { rating, comment });
      setComment('');
      notify('Seller review saved.', 'success');
      await load();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not submit seller review.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-sm text-neutral-500">
        Loading storefront...
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <p className="text-lg font-semibold text-[#242424]">Seller storefront not found</p>
        <Link to="/sellers" className="mt-4 inline-block text-sm font-medium text-[#176B45] underline">
          Back to sellers
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link to="/sellers" className="inline-flex items-center gap-1.5 text-sm text-neutral-600 hover:text-[#176B45]">
        <ArrowLeft className="w-4 h-4" /> All sellers
      </Link>

      <div className="mt-5 bg-white rounded-2xl p-8 border border-black/[0.06]">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#176B45]">
              {seller.neighborhood ? `${seller.neighborhood}, ` : ''}
              {seller.city} · {seller.pincode}
              {seller.distanceKm != null ? ` · ${seller.distanceKm} km away` : ''}
            </p>
            <h1 className="mt-2 text-3xl sm:text-4xl font-semibold text-[#242424]">
              {seller.businessName}
            </h1>
            <p className="mt-3 text-base text-neutral-600 leading-relaxed">{seller.description}</p>
          </div>
          <div className="text-sm text-neutral-600 space-y-2 shrink-0">
            <p className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#176B45]" /> {seller.address}
            </p>
            {seller.contactPhone && (
              <p className="flex items-center gap-2 tabular-nums">
                <Phone className="w-4 h-4 text-[#176B45]" /> {seller.contactPhone}
              </p>
            )}
            <p className="flex items-center gap-2 font-medium text-[#242424] tabular-nums">
              <Star className="w-4 h-4 text-[#F4A340]" fill="#F4A340" />
              {seller.ratingCount > 0
                ? `${seller.ratingAvg.toFixed(1)} average (${seller.ratingCount} reviews)`
                : 'No seller reviews yet'}
            </p>
          </div>
        </div>
      </div>

      {/* Storefront Products */}
      <section className="mt-12">
        <h2 className="text-2xl font-semibold text-[#242424]">Products by {seller.businessName}</h2>
        {products.length === 0 ? (
          <p className="mt-4 text-sm text-neutral-500">No active products listed yet.</p>
        ) : (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {products.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* Seller Reviews */}
      <section className="mt-14 pt-10 border-t border-black/[0.07] grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5">
          <h2 className="text-2xl font-semibold text-[#242424]">Seller Reviews</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Share your communication and pickup experience with this neighborhood seller.
          </p>

          {user ? (
            <form onSubmit={submitReview} className="mt-5 bg-white rounded-xl p-5 border border-black/[0.06] space-y-4">
              <div>
                <label htmlFor="seller-rating" className="block text-xs font-medium text-neutral-600 mb-1">
                  Rating
                </label>
                <select
                  id="seller-rating"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm bg-white"
                >
                  <option value={5}>5 — Excellent</option>
                  <option value={4}>4 — Good</option>
                  <option value={3}>3 — Average</option>
                  <option value={2}>2 — Below average</option>
                  <option value={1}>1 — Poor</option>
                </select>
              </div>
              <div>
                <label htmlFor="seller-comment" className="block text-xs font-medium text-neutral-600 mb-1">
                  Comment
                </label>
                <textarea
                  id="seller-comment"
                  required
                  minLength={4}
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="How was your experience?"
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white hover:bg-[#125638] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Post Seller Review'}
              </button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-neutral-600">
              <Link to="/login" className="text-[#176B45] font-medium underline">Sign in</Link> to leave a seller review.
            </p>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <p className="text-sm text-neutral-500 py-8">No seller reviews posted yet.</p>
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
