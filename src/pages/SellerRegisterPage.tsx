import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Navigation } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import type { Category } from '../types';

export function SellerRegisterPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { notify } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState({
    ownerName: '',
    email: '',
    password: '',
    phone: '',
    businessName: '',
    description: '',
    address: '',
    neighborhood: '',
    city: '',
    pincode: '',
    lat: '',
    lng: '',
  });
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/categories').then(({ data }) => {
      if (data.success) setCategories(data.categories || []);
    }).catch(() => {});
  }, []);

  const fillGps = () => {
    if (!navigator.geolocation) {
      notify('Geolocation is not supported by your browser.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: String(Math.round(pos.coords.latitude * 10000) / 10000),
          lng: String(Math.round(pos.coords.longitude * 10000) / 10000),
        }));
        setLocating(false);
        notify('Store coordinates captured.', 'success');
      },
      () => {
        setLocating(false);
        notify('Could not fetch GPS coordinates. You can enter them manually or skip.', 'info');
      }
    );
  };

  const toggleCategory = (name: string) => {
    setSelectedCats((prev) =>
      prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        ...form,
        lat: form.lat ? Number(form.lat) : undefined,
        lng: form.lng ? Number(form.lng) : undefined,
        categories: selectedCats,
      };
      const { data } = await api.post('/sellers/register', payload);
      if (data.success && data.token && data.user) {
        setSession(data.token, data.user, data.seller);
        notify('Seller application submitted! Pending administrator approval.', 'success');
        navigate('/seller');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not submit seller registration.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl p-8 border border-black/[0.06] shadow-sm">
        <h1 className="text-3xl font-semibold text-[#242424]">Register as a Local Seller</h1>
        <p className="mt-1.5 text-sm text-neutral-600">
          Create your business profile. Once approved by an administrator, you can publish products and receive neighborhood orders.
        </p>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-7 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="s-owner" className="block text-xs font-medium text-neutral-700 mb-1">Owner full name</label>
              <input
                id="s-owner"
                type="text"
                required
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="s-business" className="block text-xs font-medium text-neutral-700 mb-1">Business name</label>
              <input
                id="s-business"
                type="text"
                required
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="s-email" className="block text-xs font-medium text-neutral-700 mb-1">Business email</label>
              <input
                id="s-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="s-phone" className="block text-xs font-medium text-neutral-700 mb-1">Contact phone</label>
              <input
                id="s-phone"
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="s-pass" className="block text-xs font-medium text-neutral-700 mb-1">Password (min. 6 characters)</label>
              <input
                id="s-pass"
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="s-desc" className="block text-xs font-medium text-neutral-700 mb-1">Business description</label>
            <textarea
              id="s-desc"
              rows={3}
              required
              minLength={10}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Tell local buyers what you make or source..."
              className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="s-addr" className="block text-xs font-medium text-neutral-700 mb-1">Street address</label>
              <input
                id="s-addr"
                type="text"
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="s-hood" className="block text-xs font-medium text-neutral-700 mb-1">Neighborhood</label>
              <input
                id="s-hood"
                type="text"
                value={form.neighborhood}
                onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
                placeholder="e.g. Indiranagar"
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="s-city" className="block text-xs font-medium text-neutral-700 mb-1">City</label>
                <input
                  id="s-city"
                  type="text"
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="s-pin" className="block text-xs font-medium text-neutral-700 mb-1">PIN code</label>
                <input
                  id="s-pin"
                  type="text"
                  required
                  value={form.pincode}
                  onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                  className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#F8FAF8] p-4 border border-black/[0.06] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#242424]">Store coordinates (optional, enables Nearby map pin)</span>
              <button
                type="button"
                onClick={fillGps}
                disabled={locating}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#176B45] hover:underline cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                {locating ? 'Locating...' : 'Capture current GPS'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="any"
                placeholder="Latitude (e.g. 12.9719)"
                aria-label="Latitude"
                value={form.lat}
                onChange={(e) => setForm({ ...form, lat: e.target.value })}
                className="w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums"
              />
              <input
                type="number"
                step="any"
                placeholder="Longitude (e.g. 77.6408)"
                aria-label="Longitude"
                value={form.lng}
                onChange={(e) => setForm({ ...form, lng: e.target.value })}
                className="w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-neutral-700 mb-2">Primary categories</span>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => {
                const active = selectedCats.includes(c.name);
                return (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => toggleCategory(c.name)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#176B45] text-white border-[#176B45]'
                        : 'bg-white text-neutral-700 border-black/[0.12] hover:border-[#176B45]'
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-lg text-sm font-semibold bg-[#176B45] text-white hover:bg-[#125638] transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Submitting application...' : 'Submit Seller Application'}
          </button>
        </form>

        <p className="mt-5 text-xs text-neutral-600 text-center">
          Already have a seller account?{' '}
          <Link to="/login" className="font-medium text-[#176B45] hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
