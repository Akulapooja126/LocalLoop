import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, MapPin, Search, Navigation } from 'lucide-react';
import { api } from '../services/api';
import { useLocationContext } from '../context/LocationContext';
import { ProductCard } from '../components/ProductCard';
import type { Category, Product, Seller } from '../types';

const HERO_IMAGE = '/src/assets/images/hero_local_market_1798608580949.jpg';

export function HomePage() {
  const navigate = useNavigate();
  const { location, locating, locationError, requestGps, setManualLocation } = useLocationContext();
  const [searchQuery, setSearchQuery] = useState('');
  const [manualCity, setManualCity] = useState(location.city || '');
  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [popular, setPopular] = useState<Product[]>([]);
  const [recommended, setRecommended] = useState<Product[]>([]);
  const [recMeta, setRecMeta] = useState<{ source: string; reason: string; notice: string | null }>({
    source: 'rule-based',
    reason: '',
    notice: null,
  });
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const geoParams = new URLSearchParams();
        if (location.lat != null && location.lng != null) {
          geoParams.set('lat', String(location.lat));
          geoParams.set('lng', String(location.lng));
        }
        if (location.city) geoParams.set('city', location.city);
        const qStr = geoParams.toString() ? `?${geoParams.toString()}` : '';

        const [catRes, featRes, popRes, sellRes, recRes] = await Promise.all([
          api.get('/categories'),
          api.get(`/products?featured=true${geoParams.toString() ? `&${geoParams.toString()}` : ''}`),
          api.get(`/products?popular=true${geoParams.toString() ? `&${geoParams.toString()}` : ''}`),
          api.get(`/sellers/nearby${qStr}`),
          api.get('/ai/recommendations'),
        ]);
        if (!active) return;
        setCategories(catRes.data.categories || []);
        setFeatured((featRes.data.products || []).slice(0, 4));
        setPopular((popRes.data.products || []).slice(0, 4));
        setSellers((sellRes.data.sellers || []).slice(0, 4));
        setRecommended((recRes.data.products || []).slice(0, 4));
        setRecMeta({
          source: recRes.data.source || 'rule-based',
          reason: recRes.data.reason || '',
          notice: recRes.data.notice || null,
        });
      } catch {
        // leave empty gracefully
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [location.lat, location.lng, location.city]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (manualCity.trim()) {
      setManualLocation(manualCity.trim(), '');
      params.set('city', manualCity.trim());
    }
    navigate(`/products${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const spotlight = sellers[0];

  return (
    <div className="bg-[#F8FAF8]">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#176B45]">
              Discover Local. Support Local. Grow Together.
            </p>
            <h1 className="mt-3 text-4xl sm:text-5xl font-semibold text-[#242424] leading-[1.1] tracking-tight [text-wrap:balance]">
              Discover the Best of Your Local Community
            </h1>
            <p className="mt-4 text-base text-neutral-600 leading-relaxed max-w-xl">
              Shop pantry staples, handwoven textiles, ceramics, brass jewellery, and handmade
              botanicals directly from independent sellers in your neighborhood.
            </p>

            {/* Search & Location Bar */}
            <form
              onSubmit={handleSearch}
              className="mt-8 bg-white rounded-xl p-2 border border-black/[0.08] shadow-sm flex flex-col sm:flex-row items-stretch gap-2"
            >
              <label className="flex-1 flex items-center gap-2 px-3 py-2">
                <Search className="w-4 h-4 text-neutral-400 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products or sellers..."
                  aria-label="Search products or sellers"
                  className="w-full text-sm text-[#242424] placeholder:text-neutral-400 focus:outline-none bg-transparent"
                />
              </label>

              <div className="hidden sm:block w-px bg-black/[0.08] my-1.5" />

              <label className="flex items-center gap-2 px-3 py-2 sm:w-44">
                <MapPin className="w-4 h-4 text-neutral-400 shrink-0" />
                <input
                  type="text"
                  value={manualCity}
                  onChange={(e) => setManualCity(e.target.value)}
                  placeholder="City or neighborhood"
                  aria-label="City or neighborhood"
                  className="w-full text-sm text-[#242424] placeholder:text-neutral-400 focus:outline-none bg-transparent"
                />
              </label>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white hover:bg-[#125638] transition-colors cursor-pointer whitespace-nowrap"
              >
                Explore
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-neutral-600">
              <button
                type="button"
                onClick={requestGps}
                disabled={locating}
                className="inline-flex items-center gap-1.5 font-medium text-[#176B45] hover:underline cursor-pointer disabled:opacity-60"
              >
                <Navigation className="w-3.5 h-3.5" />
                {locating ? 'Locating...' : 'Use my current location'}
              </button>
              <span className="text-neutral-300">|</span>
              <span>Active area: {location.label}</span>
              {locationError && <span className="text-red-700">{locationError}</span>}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-72 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden bg-[#E8F5EC] border border-black/[0.06]">
              <img
                src={HERO_IMAGE}
                alt="Sunlit neighborhood artisan market counter with ceramics, honey, and handwoven textiles"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Categories Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-black/[0.06]">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#242424]">Shop by Category</h2>
            <p className="mt-1 text-sm text-neutral-600">
              Nine neighborhood departments curated from verified local businesses.
            </p>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#176B45] hover:underline whitespace-nowrap shrink-0"
          >
            All products <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <Link
              key={cat._id}
              to={`/products?category=${encodeURIComponent(cat._id)}`}
              className="group bg-white rounded-xl p-5 border border-black/[0.06] hover:border-[#176B45]/40 transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold text-[#242424] font-sans group-hover:text-[#176B45] transition-colors">
                    {cat.name}
                  </h3>
                  <span className="text-xs text-neutral-500 tabular-nums whitespace-nowrap shrink-0">
                    {cat.productCount ?? 0} items
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-neutral-600 leading-relaxed line-clamp-2">
                  {cat.description}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-black/[0.06]">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#242424]">Featured Local Finds</h2>
            <p className="mt-1 text-sm text-neutral-600">
              Small-batch essentials freshly stocked by independent makers.
            </p>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#176B45] hover:underline whitespace-nowrap shrink-0"
          >
            View catalog <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-72 rounded-xl bg-white border border-black/[0.05] animate-pulse" />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <p className="mt-6 text-sm text-neutral-500">No featured products listed yet.</p>
        ) : (
          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featured.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        )}
      </section>

      {/* Recommended Products */}
      {recommended.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-black/[0.06]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#242424]">
                Recommended for You
              </h2>
              <p className="mt-1 text-sm text-neutral-600">
                {recMeta.reason || 'Picked from browsing history, wishlist, and neighborhood favorites.'}
                {' · '}
                <span className="text-[#176B45] font-medium">
                  {recMeta.source === 'gemini' ? 'Ranked with Gemini AI' : 'Popularity fallback'}
                </span>
              </p>
            </div>
            <Link
              to="/products?sort=popular"
              className="inline-flex items-center gap-1 text-sm font-medium text-[#176B45] hover:underline whitespace-nowrap shrink-0"
            >
              See popular <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recommended.map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Nearby Sellers & Spotlight */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-black/[0.06]">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#242424]">Nearby Sellers</h2>
            <p className="mt-1 text-sm text-neutral-600">
              Meet the studios and neighborhood kitchens behind your local orders.
            </p>
          </div>
          <Link
            to="/nearby"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#176B45] hover:underline whitespace-nowrap shrink-0"
          >
            Open map view <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {spotlight && (
            <Link
              to={`/sellers/${spotlight._id}`}
              className="lg:col-span-5 bg-[#E8F5EC] rounded-2xl p-8 flex flex-col justify-between border border-[#176B45]/10 hover:border-[#176B45]/30 transition-colors"
            >
              <div>
                <p className="text-xs font-semibold text-[#176B45]">Seller Spotlight</p>
                <h3 className="mt-2 text-2xl font-semibold text-[#242424]">
                  {spotlight.businessName}
                </h3>
                <p className="mt-1 text-xs text-neutral-600">
                  {spotlight.neighborhood ? `${spotlight.neighborhood}, ` : ''}
                  {spotlight.city} · {spotlight.pincode}
                  {spotlight.distanceKm != null ? ` · ${spotlight.distanceKm} km away` : ''}
                </p>
                <p className="mt-4 text-sm text-neutral-700 leading-relaxed">
                  {spotlight.description}
                </p>
              </div>
              <div className="mt-6 flex items-center justify-between text-sm font-medium text-[#176B45]">
                <span>Visit storefront</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          )}

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {sellers.slice(spotlight ? 1 : 0, 5).map((s) => (
              <Link
                key={s._id}
                to={`/sellers/${s._id}`}
                className="bg-white rounded-xl p-5 border border-black/[0.06] hover:border-[#176B45]/35 transition-colors flex flex-col justify-between"
              >
                <div>
                  <h3 className="text-base font-semibold text-[#242424] font-sans">
                    {s.businessName}
                  </h3>
                  <p className="mt-1 text-xs text-neutral-500">
                    {s.neighborhood ? `${s.neighborhood}, ` : ''}
                    {s.city}
                    {s.distanceKm != null ? ` · ${s.distanceKm} km` : ''}
                  </p>
                  <p className="mt-2.5 text-xs text-neutral-600 line-clamp-2 leading-relaxed">
                    {s.description}
                  </p>
                </div>
                <p className="mt-4 text-xs font-medium text-[#176B45] tabular-nums">
                  {s.productCount ?? 0} listed items ·{' '}
                  {s.ratingCount > 0 ? `${s.ratingAvg.toFixed(1)} rating` : 'New seller'}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Popular Local Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-black/[0.06]">
        <h2 className="text-2xl sm:text-3xl font-semibold text-[#242424]">Popular Around You</h2>
        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {popular.map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      </section>

      {/* How LocalLoop Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 border-t border-black/[0.06]">
        <h2 className="text-2xl sm:text-3xl font-semibold text-[#242424]">How LocalLoop Works</h2>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <p className="text-sm font-semibold text-[#F4A340] tabular-nums">01. Discover nearby</p>
            <h3 className="mt-2 text-lg font-semibold text-[#242424]">Search by neighborhood</h3>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
              Share browser location or enter your city and PIN code to explore real distance-sorted
              makers on our interactive OpenStreetMap view.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#F4A340] tabular-nums">02. Order direct</p>
            <h3 className="mt-2 text-lg font-semibold text-[#242424]">Transparent local checkout</h3>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
              Add goods from multiple neighborhood sellers into one cart. Orders split cleanly per
              seller with live stock verification and price snapshots.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#F4A340] tabular-nums">03. Support & grow</p>
            <h3 className="mt-2 text-lg font-semibold text-[#242424]">Verified community feedback</h3>
            <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
              Track every status step from confirmation to delivery, leave verified buyer reviews,
              and help great local businesses thrive.
            </p>
          </div>
        </div>
      </section>

      {/* Seller Registration CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6">
        <div className="bg-[#176B45] rounded-2xl px-8 py-12 sm:px-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-semibold text-white">
              Sell Your Craft to Neighbors Who Care
            </h2>
            <p className="mt-2 text-sm text-[#E8F5EC] leading-relaxed">
              Open your storefront in minutes, manage stock and orders in one dashboard, and draft
              crisp product listings with built-in Gemini AI writing tools.
            </p>
          </div>
          <Link
            to="/seller/register"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg text-sm font-semibold bg-[#F4A340] text-[#242424] hover:brightness-95 transition whitespace-nowrap shrink-0"
          >
            Register as a Seller
          </Link>
        </div>
      </section>
    </div>
  );
}
