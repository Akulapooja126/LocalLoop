import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../services/api';
import { useLocationContext } from '../context/LocationContext';
import type { Seller } from '../types';

export function SellersPage() {
  const { location } = useLocationContext();
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (location.lat != null && location.lng != null) {
      params.set('lat', String(location.lat));
      params.set('lng', String(location.lng));
    }
    api
      .get(`/sellers?${params.toString()}`)
      .then(({ data }) => {
        if (active && data.success) setSellers(data.sellers || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [q, location.lat, location.lng]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-black/[0.07]">
        <div>
          <h1 className="text-3xl font-semibold text-[#242424]">Local Sellers Directory</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Approved independent businesses serving your neighborhood.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search sellers..."
              aria-label="Search sellers"
              className="rounded-lg border border-black/[0.12] bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
            />
          </div>
          <Link
            to="/seller/register"
            className="px-4 py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white hover:bg-[#125638] whitespace-nowrap"
          >
            Join as Seller
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-xl bg-white border border-black/[0.05] animate-pulse" />
          ))}
        </div>
      ) : sellers.length === 0 ? (
        <p className="mt-10 text-center text-sm text-neutral-500">No sellers matched your search.</p>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {sellers.map((s) => (
            <Link
              key={s._id}
              to={`/sellers/${s._id}`}
              className="bg-white rounded-xl overflow-hidden border border-black/[0.06] hover:border-[#176B45]/40 transition-colors flex flex-col"
            >
              <div className="p-6 flex-1">
                <p className="text-xs text-[#176B45] font-medium">
                  {s.neighborhood ? `${s.neighborhood}, ` : ''}
                  {s.city}
                  {s.distanceKm != null ? ` · ${s.distanceKm} km away` : ''}
                </p>
                <h2 className="mt-1.5 text-xl font-semibold text-[#242424]">{s.businessName}</h2>
                <p className="mt-2.5 text-sm text-neutral-600 leading-relaxed line-clamp-3">
                  {s.description}
                </p>
              </div>
              <div className="px-6 py-3.5 border-t border-black/[0.05] flex items-center justify-between text-xs text-neutral-500 tabular-nums">
                <span>{s.productCount ?? 0} product(s)</span>
                <span>
                  {s.ratingCount > 0 ? `${s.ratingAvg.toFixed(1)} rating (${s.ratingCount})` : 'New seller'}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
