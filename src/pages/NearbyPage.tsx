import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Navigation } from 'lucide-react';
import { api } from '../services/api';
import { useLocationContext } from '../context/LocationContext';
import { SellerMap } from '../components/SellerMap';
import type { Seller } from '../types';

export function NearbyPage() {
  const { location, locating, locationError, requestGps, setManualLocation, clearLocation } =
    useLocationContext();
  const [cityInput, setCityInput] = useState(location.city);
  const [pinInput, setPinInput] = useState(location.pincode);
  const [radiusKm, setRadiusKm] = useState<string>('');
  const [viewMode, setViewMode] = useState<'both' | 'map' | 'list'>('both');
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [hasUserCoords, setHasUserCoords] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (location.lat != null && location.lng != null) {
      params.set('lat', String(location.lat));
      params.set('lng', String(location.lng));
    }
    if (location.city) params.set('city', location.city);
    if (location.pincode) params.set('pincode', location.pincode);
    if (radiusKm) params.set('radiusKm', radiusKm);

    api
      .get(`/sellers/nearby?${params.toString()}`)
      .then(({ data }) => {
        if (!active || !data.success) return;
        setSellers(data.sellers || []);
        setHasUserCoords(Boolean(data.hasUserCoordinates));
      })
      .catch(() => {
        if (active) setSellers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [location.lat, location.lng, location.city, location.pincode, radiusKm]);

  const applyManual = (e: React.FormEvent) => {
    e.preventDefault();
    setManualLocation(cityInput, pinInput);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="pb-6 border-b border-black/[0.07] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-[#242424]">Nearby Local Sellers</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Distances are calculated from actual coordinates using OpenStreetMap &amp; GeoJSON records.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#E8F5EC] rounded-lg self-start">
          {(['both', 'map', 'list'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer capitalize ${
                viewMode === mode
                  ? 'bg-white text-[#176B45] shadow-sm'
                  : 'text-[#242424]/70 hover:text-[#176B45]'
              }`}
            >
              {mode === 'both' ? 'Split View' : mode}
            </button>
          ))}
        </div>
      </div>

      {/* Location Controls */}
      <div className="mt-6 bg-white rounded-xl p-5 border border-black/[0.06] flex flex-col lg:flex-row gap-4 lg:items-end justify-between">
        <div className="flex flex-col sm:flex-row gap-3 flex-1 items-stretch sm:items-end">
          <button
            type="button"
            onClick={requestGps}
            disabled={locating}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white hover:bg-[#125638] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Navigation className="w-4 h-4" />
            {locating ? 'Requesting GPS...' : 'Use Browser Location'}
          </button>

          <form onSubmit={applyManual} className="flex flex-wrap sm:flex-nowrap items-end gap-2 flex-1">
            <div className="flex-1 min-w-[140px]">
              <label htmlFor="nearby-city" className="block text-xs font-medium text-neutral-600 mb-1">
                City / Neighborhood
              </label>
              <input
                id="nearby-city"
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="e.g. Bengaluru"
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
              />
            </div>
            <div className="w-32">
              <label htmlFor="nearby-pin" className="block text-xs font-medium text-neutral-600 mb-1">
                PIN Code
              </label>
              <input
                id="nearby-pin"
                type="text"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="560038"
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#176B45]/25"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-medium bg-[#E8F5EC] text-[#176B45] hover:bg-[#176B45] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Apply
            </button>
          </form>
        </div>

        <div className="flex items-end gap-3">
          {hasUserCoords && (
            <div>
              <label htmlFor="nearby-radius" className="block text-xs font-medium text-neutral-600 mb-1">
                Max radius
              </label>
              <select
                id="nearby-radius"
                value={radiusKm}
                onChange={(e) => setRadiusKm(e.target.value)}
                className="rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm"
              >
                <option value="">Any distance</option>
                <option value="5">Within 5 km</option>
                <option value="10">Within 10 km</option>
                <option value="25">Within 25 km</option>
                <option value="50">Within 50 km</option>
              </select>
            </div>
          )}
          {location.source !== 'unset' && (
            <button
              type="button"
              onClick={() => {
                clearLocation();
                setCityInput('');
                setPinInput('');
                setRadiusKm('');
              }}
              className="text-xs font-medium text-neutral-600 hover:text-red-700 py-2.5 cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {locationError && (
        <p className="mt-3 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5">
          {locationError}
        </p>
      )}

      {!hasUserCoords && (
        <p className="mt-3 text-xs text-neutral-500">
          Distance estimates appear only after sharing real browser GPS coordinates. Without GPS, sellers are ordered by community rating.
        </p>
      )}

      <div
        className={`mt-6 grid gap-6 ${
          viewMode === 'both' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
        }`}
      >
        {(viewMode === 'both' || viewMode === 'map') && (
          <div className={viewMode === 'both' ? 'lg:col-span-7' : ''}>
            <SellerMap
              sellers={sellers}
              userCoords={{ lat: location.lat, lng: location.lng }}
              heightClass={viewMode === 'map' ? 'h-[560px]' : 'h-[460px]'}
            />
          </div>
        )}

        {(viewMode === 'both' || viewMode === 'list') && (
          <div className={`${viewMode === 'both' ? 'lg:col-span-5' : ''} space-y-4`}>
            {loading ? (
              <div className="h-40 rounded-xl bg-white border border-black/[0.05] animate-pulse" />
            ) : sellers.length === 0 ? (
              <div className="bg-white rounded-xl p-8 border border-black/[0.06] text-center">
                <MapPin className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-[#242424]">No sellers found in this area</p>
                <p className="text-xs text-neutral-500 mt-1">Try expanding your radius or clearing the city filter.</p>
              </div>
            ) : (
              sellers.map((s) => (
                <Link
                  key={s._id}
                  to={`/sellers/${s._id}`}
                  className="block bg-white rounded-xl p-5 border border-black/[0.06] hover:border-[#176B45]/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-[#242424] font-sans">
                        {s.businessName}
                      </h3>
                      <p className="mt-1 text-xs text-neutral-500">
                        {s.neighborhood ? `${s.neighborhood}, ` : ''}
                        {s.city} · {s.pincode}
                      </p>
                    </div>
                    {s.distanceKm != null && (
                      <span className="text-xs font-semibold text-[#176B45] tabular-nums whitespace-nowrap shrink-0">
                        {s.distanceKm} km away
                      </span>
                    )}
                  </div>
                  <p className="mt-2.5 text-xs text-neutral-600 line-clamp-2 leading-relaxed">
                    {s.description}
                  </p>
                  <div className="mt-3 pt-2.5 border-t border-black/[0.05] flex items-center justify-between text-xs text-neutral-500">
                    <span className="tabular-nums">{s.productCount ?? 0} product(s)</span>
                    <span className="tabular-nums">
                      {s.ratingCount > 0 ? `${s.ratingAvg.toFixed(1)} rating (${s.ratingCount})` : 'No reviews yet'}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
