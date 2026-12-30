import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Trash2 } from 'lucide-react';
import { api, extractErrorMessage, formatCurrency, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProductCard } from '../components/ProductCard';
import type {
  Address,
  FeedbackItem,
  NotificationItem,
  Order,
  Product,
  Review,
} from '../types';

type Tab = 'orders' | 'wishlist' | 'recent' | 'addresses' | 'notifications' | 'reviews' | 'feedback' | 'profile';

export function CustomerDashboardPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading, refreshMe, logout } = useAuth();
  const { refreshWishlist, clearLocalCartState } = useCart();
  const { notify } = useToast();

  const [tab, setTab] = useState<Tab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [recent, setRecent] = useState<Product[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);

  const [profileForm, setProfileForm] = useState({ name: '', phone: '' });
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipientName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    isDefault: true,
  });
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);

  const loadAll = async () => {
    try {
      const [ord, wl, rec, addr, notif, rev, fb] = await Promise.all([
        api.get('/orders/my'),
        api.get('/wishlist'),
        api.get('/products/recently-viewed'),
        api.get('/auth/addresses'),
        api.get('/notifications'),
        api.get('/reviews/my'),
        api.get('/feedback/my'),
      ]);
      setOrders(ord.data.orders || []);
      setWishlist(wl.data.items || []);
      setRecent(rec.data.products || []);
      setAddresses(addr.data.addresses || []);
      setNotifications(notif.data.notifications || []);
      setReviews(rev.data.reviews || []);
      setFeedback(fb.data.feedback || []);
    } catch {
      // handled per route
    }
  };

  useEffect(() => {
    if (user) {
      setProfileForm({ name: user.name, phone: user.phone || '' });
      setAddrForm((p) => ({ ...p, recipientName: user.name, phone: user.phone || '' }));
      void loadAll();
    }
  }, [user]);

  if (authLoading) {
    return <div className="max-w-6xl mx-auto px-4 py-16 text-sm text-neutral-500">Loading dashboard...</div>;
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-[#242424]">Sign in to your account</h1>
        <Link to="/login" className="mt-5 inline-block px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white">
          Sign In
        </Link>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/auth/profile', profileForm);
      await refreshMe();
      notify('Profile updated.', 'success');
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not update profile.'), 'error');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/addresses', addrForm);
      setAddrForm({
        label: 'Home',
        recipientName: user.name,
        phone: user.phone || '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        pincode: '',
        isDefault: false,
      });
      notify('Address saved.', 'success');
      await loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not save address.'), 'error');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await api.delete(`/auth/addresses/${id}`);
      notify('Address removed.', 'info');
      await loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not delete address.'), 'error');
    }
  };

  const handleCancelOrder = async () => {
    if (!cancelTarget) return;
    try {
      await api.put(`/orders/${cancelTarget._id}/status`, { status: 'Cancelled' });
      notify(`Order ${cancelTarget.orderNumber} cancelled.`, 'info');
      setCancelTarget(null);
      await loadAll();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not cancel order.'), 'error');
    }
  };

  const handleMarkRead = async (id: string) => {
    await api.put(`/notifications/${id}/read`);
    await loadAll();
    await refreshMe();
  };

  const handleMarkAllRead = async () => {
    await api.put('/notifications/read-all');
    await loadAll();
    await refreshMe();
  };

  const handleLogout = async () => {
    await logout();
    clearLocalCartState();
    await refreshWishlist();
    navigate('/');
  };

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'orders', label: `Orders (${orders.length})` },
    { id: 'wishlist', label: `Wishlist (${wishlist.length})` },
    { id: 'recent', label: 'Recently Viewed' },
    { id: 'addresses', label: 'Addresses' },
    { id: 'notifications', label: `Alerts (${notifications.filter((n) => !n.isRead).length})` },
    { id: 'reviews', label: 'My Reviews' },
    { id: 'feedback', label: 'Feedback' },
    { id: 'profile', label: 'Profile' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-black/[0.07]">
        <div>
          <p className="text-xs font-medium text-[#176B45]">Customer Account</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#242424]">Welcome, {user.name}</h1>
        </div>
        <div className="flex items-center gap-3">
          {user.role === 'seller' && (
            <Link to="/seller" className="px-4 py-2 rounded-lg text-sm font-medium bg-[#E8F5EC] text-[#176B45]">
              Seller Dashboard
            </Link>
          )}
          {user.role === 'admin' && (
            <Link to="/admin" className="px-4 py-2 rounded-lg text-sm font-medium bg-[#E8F5EC] text-[#176B45]">
              Admin Dashboard
            </Link>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-black/[0.12] hover:bg-neutral-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[#176B45] text-white'
                : 'bg-white text-neutral-700 border border-black/[0.08] hover:border-[#176B45]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {tab === 'orders' && (
          <div className="space-y-5">
            {orders.length === 0 ? (
              <div className="bg-white rounded-xl p-10 border border-black/[0.06] text-center">
                <p className="text-sm font-medium text-[#242424]">You have not placed any orders yet.</p>
                <Link to="/products" className="mt-4 inline-block px-4 py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white">
                  Browse Local Goods
                </Link>
              </div>
            ) : (
              orders.map((ord) => (
                <div key={ord._id} className="bg-white rounded-2xl p-6 border border-black/[0.06]">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-black/[0.06]">
                    <div>
                      <p className="text-sm font-semibold text-[#242424] tabular-nums">{ord.orderNumber}</p>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        {formatDate(ord.createdAt)} · {ord.paymentMethod === 'COD' ? 'Cash on Delivery' : 'Demo Payment (No Real Charge)'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-[#176B45]">{ord.overallStatus}</p>
                      <p className="text-sm font-semibold text-[#242424] tabular-nums mt-0.5">
                        {formatCurrency(ord.total)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-4">
                    {ord.fulfilmentGroups.map((g) => (
                      <div key={g.sellerId} className="rounded-xl bg-[#F8FAF8] p-4 border border-black/[0.05]">
                        <div className="flex items-center justify-between text-xs mb-2">
                          <span className="font-semibold text-[#242424]">{g.sellerName}</span>
                          <span className="font-medium text-[#176B45]">{g.status}</span>
                        </div>
                        <div className="space-y-1.5 text-sm">
                          {g.items.map((it) => (
                            <div key={it.productId} className="flex justify-between gap-2">
                              <Link to={`/products/${it.productId}`} className="text-neutral-700 hover:text-[#176B45] truncate">
                                {it.nameSnapshot} × {it.quantity}
                              </Link>
                              <span className="tabular-nums text-neutral-800 shrink-0">
                                {formatCurrency(it.lineTotal)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {ord.overallStatus === 'Pending' && (
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setCancelTarget(ord)}
                        className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                      >
                        Cancel pending order
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'wishlist' && (
          wishlist.length === 0 ? (
            <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">Your wishlist is empty.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {wishlist.map((p) => (
                <ProductCard key={p._id} product={p} />
              ))}
            </div>
          )
        )}

        {tab === 'recent' && (
          recent.length === 0 ? (
            <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">
              Products you view will appear here automatically.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {recent.map((p) => (
                <ProductCard key={p._id} product={p} />
              ))}
            </div>
          )
        )}

        {tab === 'addresses' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form onSubmit={handleAddAddress} className="lg:col-span-5 bg-white rounded-xl p-6 border border-black/[0.06] space-y-3">
              <h2 className="text-lg font-semibold text-[#242424]">Add Delivery Address</h2>
              <input required placeholder="Label (Home, Work)" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
              <input required placeholder="Recipient name" value={addrForm.recipientName} onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
              <input required placeholder="Phone" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
              <input required placeholder="Address line 1" value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
                <input required placeholder="PIN code" value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white cursor-pointer">
                Save Address
              </button>
            </form>
            <div className="lg:col-span-7 space-y-3">
              {addresses.length === 0 ? (
                <p className="text-sm text-neutral-500 bg-white rounded-xl p-6 border border-black/[0.06]">No saved addresses yet.</p>
              ) : (
                addresses.map((a) => (
                  <div key={a._id} className="bg-white rounded-xl p-5 border border-black/[0.06] flex items-start justify-between gap-4">
                    <div className="text-sm">
                      <p className="font-semibold text-[#242424]">{a.label} · {a.recipientName}</p>
                      <p className="text-xs text-neutral-600 mt-1">{a.line1}, {a.city} — {a.pincode}</p>
                      <p className="text-xs text-neutral-500 tabular-nums mt-0.5">{a.phone}</p>
                    </div>
                    <button type="button" onClick={() => handleDeleteAddress(a._id)} className="text-neutral-400 hover:text-red-700 cursor-pointer" aria-label="Delete address">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <button type="button" onClick={handleMarkAllRead} className="text-xs font-medium text-[#176B45] hover:underline cursor-pointer">
                Mark all as read
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div key={n._id} className={`rounded-xl p-5 border flex items-start justify-between gap-4 ${n.isRead ? 'bg-white border-black/[0.06]' : 'bg-[#E8F5EC]/60 border-[#176B45]/25'}`}>
                  <div>
                    <p className="text-sm font-semibold text-[#242424]">{n.title}</p>
                    <p className="text-xs text-neutral-700 mt-1">{n.message}</p>
                    <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">{formatDate(n.createdAt)}</p>
                  </div>
                  {!n.isRead && (
                    <button type="button" onClick={() => handleMarkRead(n._id)} className="text-xs font-medium text-[#176B45] whitespace-nowrap cursor-pointer">
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'reviews' && (
          reviews.length === 0 ? (
            <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">No product reviews written yet.</p>
          ) : (
            <div className="space-y-3">
              {reviews.map((r) => (
                <div key={r._id} className="bg-white rounded-xl p-5 border border-black/[0.06]">
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold text-[#242424]">{r.productName}</span>
                    <span className="text-xs text-[#F4A340] font-medium tabular-nums">{r.rating} / 5</span>
                  </div>
                  <p className="text-sm text-neutral-700 mt-2">{r.comment}</p>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'feedback' && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Link to="/feedback" className="text-xs font-medium text-[#176B45] hover:underline">
                Submit new feedback
              </Link>
            </div>
            {feedback.length === 0 ? (
              <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">No feedback history yet.</p>
            ) : (
              feedback.map((f) => (
                <div key={f._id} className="bg-white rounded-xl p-5 border border-black/[0.06]">
                  <div className="flex justify-between gap-2">
                    <p className="text-sm font-semibold text-[#242424]">{f.subject}</p>
                    <span className="text-xs font-medium text-[#176B45]">{f.status}</span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-0.5">{f.category} · {formatDate(f.createdAt)}</p>
                  <p className="text-sm text-neutral-700 mt-2">{f.message}</p>
                  {f.adminResponse && (
                    <p className="mt-3 rounded-lg bg-[#E8F5EC] p-3 text-xs text-[#242424]">
                      <strong>Response:</strong> {f.adminResponse}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="max-w-md bg-white rounded-xl p-6 border border-black/[0.06] space-y-4">
            <h2 className="text-lg font-semibold text-[#242424]">Profile Information</h2>
            <div>
              <label htmlFor="prof-email" className="block text-xs font-medium text-neutral-600 mb-1">Email</label>
              <input id="prof-email" disabled value={user.email} className="w-full rounded-lg border border-black/[0.08] bg-neutral-50 px-3 py-2 text-sm text-neutral-500" />
            </div>
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-neutral-600 mb-1">Full name</label>
              <input id="prof-name" required value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-neutral-600 mb-1">Phone</label>
              <input id="prof-phone" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white cursor-pointer">
              Save Changes
            </button>
          </form>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this order?"
        description={`Order ${cancelTarget?.orderNumber} will be cancelled and its items returned to seller stock.`}
        confirmLabel="Cancel Order"
        danger
        onConfirm={handleCancelOrder}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
