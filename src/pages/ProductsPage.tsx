import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../services/api';
import { useLocationContext } from '../context/LocationContext';
import { ProductCard } from '../components/ProductCard';
import type { Category, Product } from '../types';

export function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { location } = useLocationContext();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'all');
  const [city, setCity] = useState(searchParams.get('city') || location.city || '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');
  const [inStock, setInStock] = useState(false);

  useEffect(() => {
    api.get('/categories').then(({ data }) => {
      if (data.success) setCategories(data.categories || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (category && category !== 'all') params.set('category', category);
    if (city.trim()) params.set('city', city.trim());
    if (minPrice.trim()) params.set('minPrice', minPrice.trim());
    if (maxPrice.trim()) params.set('maxPrice', maxPrice.trim());
    if (sort) params.set('sort', sort);
    if (inStock) params.set('inStock', 'true');
    if (location.lat != null && location.lng != null) {
      params.set('lat', String(location.lat));
      params.set('lng', String(location.lng));
    }

    api
      .get(`/products?${params.toString()}`)
      .then(({ data }) => {
        if (active && data.success) setProducts(data.products || []);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, category, city, minPrice, maxPrice, sort, inStock, location.lat, location.lng]);

  const resetFilters = () => {
    setQ('');
    setCategory('all');
    setCity('');
    setMinPrice('');
    setMaxPrice('');
    setSort('newest');
    setInStock(false);
    setSearchParams({});
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-black/[0.07]">
        <div>
          <h1 className="text-3xl font-semibold text-[#242424]">Browse Local Products</h1>
          <p className="mt-1 text-sm text-neutral-600 tabular-nums">
            {loading ? 'Loading catalog...' : `${products.length} item(s) found`}
            {location.source !== 'unset' ? ` · Location: ${location.label}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-neutral-600 whitespace-nowrap" htmlFor="sort-select">
            Sort by
          </label>
          <select
            id="sort-select"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm text-[#242424] focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
          >
            <option value="newest">Newest</option>
            <option value="popular">Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
            <option value="nearby">Nearest First</option>
          </select>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3 space-y-6">
          <div className="bg-white rounded-xl p-5 border border-black/[0.06] space-y-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#242424]">
                <SlidersHorizontal className="w-4 h-4 text-[#176B45]" />
                Filters
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-[#176B45] hover:underline cursor-pointer inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" /> Reset
              </button>
            </div>

            <div>
              <label htmlFor="catalog-search" className="block text-xs font-medium text-neutral-600 mb-1.5">
                Search name or seller
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="catalog-search"
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Honey, linen, studio..."
                  className="w-full rounded-lg border border-black/[0.12] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
                />
              </div>
            </div>

            <div>
              <label htmlFor="catalog-category" className="block text-xs font-medium text-neutral-600 mb-1.5">
                Category
              </label>
              <select
                id="catalog-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="catalog-city" className="block text-xs font-medium text-neutral-600 mb-1.5">
                City or neighborhood
              </label>
              <input
                id="catalog-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Indiranagar"
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-neutral-600 mb-1.5">Price range (₹)</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="Min"
                  aria-label="Minimum price"
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
                />
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Max"
                  aria-label="Maximum price"
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-[#242424] cursor-pointer">
              <input
                type="checkbox"
                checked={inStock}
                onChange={(e) => setInStock(e.target.checked)}
                className="accent-[#176B45] w-4 h-4 rounded"
              />
              In stock only
            </label>
          </div>
        </aside>

        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-72 rounded-xl bg-white border border-black/[0.05] animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white rounded-xl border border-black/[0.06] py-16 px-6 text-center">
              <p className="text-base font-semibold text-[#242424]">No matching products found</p>
              <p className="mt-1 text-sm text-neutral-500">
                Try clearing a filter or broadening your neighborhood search.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 px-4 py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
