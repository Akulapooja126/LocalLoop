import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, extractErrorMessage, formatCurrency } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../components/Toast';
import type { Address } from '../types';

export function CheckoutPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { cart, refreshCart } = useCart();
  const { notify } = useToast();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'DEMO_PAYMENT'>('COD');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    label: 'Home',
    recipientName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
  });

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      recipientName: prev.recipientName || user.name,
      phone: prev.phone || user.phone || '',
    }));
    api
      .get('/auth/addresses')
      .then(({ data }) => {
        if (data.success && data.addresses?.length > 0) {
          setAddresses(data.addresses);
          const def = data.addresses.find((a: Address) => a.isDefault) || data.addresses[0];
          setSelectedAddressId(def._id);
        }
      })
      .catch(() => {});
  }, [user]);

  if (authLoading) {
    return <div className="max-w-4xl mx-auto px-4 py-16 text-sm text-neutral-500">Loading checkout...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-[#242424]">Sign in to checkout</h1>
        <p className="mt-2 text-sm text-neutral-600">
          Your cart and order tracking require a customer account.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-block px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-[#242424]">Your cart is empty</h1>
        <Link
          to="/products"
          className="mt-5 inline-block px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white"
        >
          Browse Products
        </Link>
      </div>
    );
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      let shippingAddress = form;
      if (selectedAddressId !== 'new') {
        const chosen = addresses.find((a) => a._id === selectedAddressId);
        if (chosen) {
          shippingAddress = {
            label: chosen.label,
            recipientName: chosen.recipientName,
            phone: chosen.phone,
            line1: chosen.line1,
            line2: chosen.line2,
            city: chosen.city,
            state: chosen.state,
            pincode: chosen.pincode,
          };
        }
      }
      const { data } = await api.post('/orders', {
        shippingAddress,
        paymentMethod,
        notes,
      });
      if (data.success && data.order) {
        await refreshCart();
        notify(`Order ${data.order.orderNumber} placed successfully!`, 'success');
        navigate('/dashboard');
      }
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not place order.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="text-3xl font-semibold text-[#242424]">Checkout</h1>
      <p className="mt-1 text-sm text-neutral-600">
        Items are verified against live stock and grouped per local seller on placement.
      </p>

      <form onSubmit={handlePlaceOrder} className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-black/[0.06] space-y-4">
            <h2 className="text-lg font-semibold text-[#242424]">1. Delivery Address</h2>

            {addresses.length > 0 && (
              <div className="space-y-2.5">
                {addresses.map((addr) => (
                  <label
                    key={addr._id}
                    className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                      selectedAddressId === addr._id
                        ? 'border-[#176B45] bg-[#E8F5EC]/50'
                        : 'border-black/[0.08] hover:border-[#176B45]/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="address"
                      checked={selectedAddressId === addr._id}
                      onChange={() => setSelectedAddressId(addr._id)}
                      className="mt-1 accent-[#176B45]"
                    />
                    <div className="text-sm">
                      <p className="font-semibold text-[#242424]">
                        {addr.label} · {addr.recipientName}
                      </p>
                      <p className="text-neutral-600 text-xs mt-0.5">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}
                        {addr.state ? `, ${addr.state}` : ''} — {addr.pincode}
                      </p>
                      <p className="text-neutral-500 text-xs tabular-nums mt-0.5">{addr.phone}</p>
                    </div>
                  </label>
                ))}
                <label className="flex items-center gap-2 text-sm text-[#176B45] font-medium cursor-pointer pt-1">
                  <input
                    type="radio"
                    name="address"
                    checked={selectedAddressId === 'new'}
                    onChange={() => setSelectedAddressId('new')}
                    className="accent-[#176B45]"
                  />
                  Use a different address
                </label>
              </div>
            )}

            {selectedAddressId === 'new' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label htmlFor="chk-name" className="block text-xs font-medium text-neutral-700 mb-1">Recipient name</label>
                  <input
                    id="chk-name"
                    required
                    value={form.recipientName}
                    onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
                    className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="chk-phone" className="block text-xs font-medium text-neutral-700 mb-1">Phone number</label>
                  <input
                    id="chk-phone"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="chk-line1" className="block text-xs font-medium text-neutral-700 mb-1">Street address</label>
                  <input
                    id="chk-line1"
                    required
                    value={form.line1}
                    onChange={(e) => setForm({ ...form, line1: e.target.value })}
                    className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="chk-city" className="block text-xs font-medium text-neutral-700 mb-1">City</label>
                  <input
                    id="chk-city"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="chk-pin" className="block text-xs font-medium text-neutral-700 mb-1">PIN code</label>
                  <input
                    id="chk-pin"
                    required
                    value={form.pincode}
                    onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                    className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-6 border border-black/[0.06] space-y-4">
            <h2 className="text-lg font-semibold text-[#242424]">2. Payment Method</h2>

            <label
              className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                paymentMethod === 'COD'
                  ? 'border-[#176B45] bg-[#E8F5EC]/50'
                  : 'border-black/[0.08]'
              }`}
            >
              <input
                type="radio"
                name="payment"
                checked={paymentMethod === 'COD'}
                onChange={() => setPaymentMethod('COD')}
                className="mt-1 accent-[#176B45]"
              />
              <div>
                <p className="text-sm font-semibold text-[#242424]">Cash on Delivery (COD)</p>
                <p className="text-xs text-neutral-600 mt-0.5">
                  Pay in cash or local UPI directly when your order arrives or is picked up.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${
                paymentMethod === 'DEMO_PAYMENT'
                  ? 'border-[#F4A340] bg-[#FEF8ED]'
                  : 'border-black/[0.08]'
              }`}
            >
              <input
                type="radio"
                name="payment"
                checked={paymentMethod === 'DEMO_PAYMENT'}
                onChange={() => setPaymentMethod('DEMO_PAYMENT')}
                className="mt-1 accent-[#176B45]"
              />
              <div>
                <p className="text-sm font-semibold text-[#242424]">
                  Demo Payment (Demonstration Only — No Real Charge)
                </p>
                <p className="text-xs text-neutral-600 mt-0.5">
                  Simulated online payment option for evaluation. No live payment gateway is connected and no card is charged.
                </p>
              </div>
            </label>

            <div>
              <label htmlFor="chk-notes" className="block text-xs font-medium text-neutral-700 mb-1">
                Delivery notes (optional)
              </label>
              <textarea
                id="chk-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Landmark, pickup window preference..."
                className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-5 bg-white rounded-2xl p-6 border border-black/[0.06] lg:sticky lg:top-24">
          <h2 className="text-lg font-semibold text-[#242424]">Order Summary</h2>
          <div className="mt-4 divide-y divide-black/[0.06]">
            {cart.items.map((item) => (
              <div key={item._id} className="py-3 flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-[#242424] truncate">{item.name}</p>
                  <p className="text-xs text-neutral-500 tabular-nums">
                    {item.sellerName} · Qty {item.quantity} × {formatCurrency(item.price)}
                  </p>
                </div>
                <span className="font-semibold text-[#242424] tabular-nums shrink-0">
                  {formatCurrency(item.lineTotal)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-black/[0.07] space-y-2 text-sm">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(cart.subtotal)}</span>
            </div>
            <div className="flex justify-between text-neutral-600">
              <span>Local delivery</span>
              <span className="tabular-nums">
                {cart.deliveryFee === 0 ? 'Free' : formatCurrency(cart.deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#242424] pt-2 border-t border-black/[0.06]">
              <span>Total</span>
              <span className="tabular-nums">{formatCurrency(cart.total)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-6 w-full py-3 rounded-lg text-sm font-semibold bg-[#176B45] text-white hover:bg-[#125638] transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Placing order...' : `Place Order (${formatCurrency(cart.total)})`}
          </button>
        </aside>
      </form>
    </div>
  );
}
