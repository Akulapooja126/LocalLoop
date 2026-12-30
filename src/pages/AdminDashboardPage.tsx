import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Trash2 } from 'lucide-react';
import { api, extractErrorMessage, formatCurrency, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Category, FeedbackItem, Order, OrderStatus, Product, Seller, User } from '../types';

type Tab = 'overview' | 'sellers' | 'users' | 'products' | 'orders' | 'categories' | 'feedback' | 'announcements';

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading, setSession, logout } = useAuth();
  const { notify } = useToast();

  const [setupChecked, setSetupChecked] = useState(false);
  const [adminExists, setAdminExists] = useState(true);
  const [setupForm, setSetupForm] = useState({ name: '', email: '', password: '' });
  const [setupBusy, setSetupBusy] = useState(false);

  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<Record<string, number>>({});
  const [statusDist, setStatusDist] = useState<Record<string, number>>({});
  const [activity, setActivity] = useState<Array<{ id: string; type: string; summary: string; timestamp: string }>>([]);
  const [integrations, setIntegrations] = useState<{
    databaseMode: string;
    databaseLabel: string;
    geminiConfigured: boolean;
    cloudinaryConfigured: boolean;
  } | null>(null);

  const [sellers, setSellers] = useState<Seller[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);

  const [newCat, setNewCat] = useState({ name: '', description: '' });
  const [announcement, setAnnouncement] = useState({ title: '', message: '', audience: 'all' });
  const [responseDrafts, setResponseDrafts] = useState<Record<string, string>>({});
  const [prodDeleteTarget, setProdDeleteTarget] = useState<Product | null>(null);

  useEffect(() => {
    api
      .get('/auth/setup-status')
      .then(({ data }) => {
        setAdminExists(Boolean(data.adminExists));
      })
      .catch(() => {})
      .finally(() => setSetupChecked(true));
  }, []);

  const loadAdminData = async () => {
    try {
      const [an, sel, usr, prd, ord, cat, fb] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/sellers'),
        api.get('/admin/users'),
        api.get('/admin/products'),
        api.get('/admin/orders'),
        api.get('/categories'),
        api.get('/admin/feedback'),
      ]);
      setStats(an.data.stats || {});
      setStatusDist(an.data.orderStatusDistribution || {});
      setActivity(an.data.recentActivity || []);
      setIntegrations(an.data.integrations || null);
      setSellers(sel.data.sellers || []);
      setUsers(usr.data.users || []);
      setProducts(prd.data.products || []);
      setOrders(ord.data.orders || []);
      setCategories(cat.data.categories || []);
      setFeedback(fb.data.feedback || []);
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAdminData();
    }
  }, [user]);

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupBusy(true);
    try {
      const { data } = await api.post('/auth/setup-admin', setupForm);
      if (data.success && data.token && data.user) {
        setSession(data.token, data.user);
        setAdminExists(true);
        notify('Administrator account created.', 'success');
      }
    } catch (err) {
      notify(extractErrorMessage(err, 'Setup failed.'), 'error');
    } finally {
      setSetupBusy(false);
    }
  };

  if (authLoading || !setupChecked) {
    return <div className="max-w-6xl mx-auto px-4 py-16 text-sm text-neutral-500">Loading administrator portal...</div>;
  }

  if (!user && !adminExists) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl p-8 border border-black/[0.06] shadow-sm">
          <h1 className="text-2xl font-semibold text-[#242424]">First-Run Administrator Setup</h1>
          <p className="mt-2 text-sm text-neutral-600">
            No administrator account exists yet. Create one securely to unlock marketplace management. This form locks permanently after setup.
          </p>
          <form onSubmit={handleSetupAdmin} className="mt-6 space-y-4">
            <input required placeholder="Administrator name" value={setupForm.name} onChange={(e) => setSetupForm({ ...setupForm, name: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2.5 text-sm" />
            <input required type="email" placeholder="Admin email" value={setupForm.email} onChange={(e) => setSetupForm({ ...setupForm, email: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2.5 text-sm" />
            <input required minLength={8} type="password" placeholder="Password (min 8 chars)" value={setupForm.password} onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2.5 text-sm" />
            <button type="submit" disabled={setupBusy} className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#176B45] text-white cursor-pointer disabled:opacity-60">
              {setupBusy ? 'Creating admin...' : 'Create Administrator Account'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-[#242424]">Administrator Access Required</h1>
        <p className="mt-2 text-sm text-neutral-600">Please sign in with an administrator account.</p>
        <Link to="/login" className="mt-5 inline-block px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white">
          Sign In
        </Link>
      </div>
    );
  }

  const updateSellerStatus = async (id: string, approvalStatus: 'approved' | 'rejected' | 'suspended') => {
    try {
      await api.put(`/admin/sellers/${id}/status`, { approvalStatus });
      notify(`Seller marked ${approvalStatus}.`, 'success');
      await loadAdminData();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const toggleUserActive = async (u: User) => {
    try {
      await api.put(`/admin/users/${u._id}/status`, { isActive: !u.isActive });
      notify(`${u.name} ${!u.isActive ? 'activated' : 'deactivated'}.`, 'info');
      await loadAdminData();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const deleteProduct = async () => {
    if (!prodDeleteTarget) return;
    try {
      await api.delete(`/products/${prodDeleteTarget._id}`);
      setProdDeleteTarget(null);
      notify('Product removed.', 'info');
      await loadAdminData();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await api.put(`/orders/${orderId}/status`, { status });
      notify('Order status updated.', 'success');
      await loadAdminData();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/categories', newCat);
      setNewCat({ name: '', description: '' });
      notify('Category created.', 'success');
      await loadAdminData();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const removeCategory = async (id: string) => {
    try {
      await api.delete(`/categories/${id}`);
      notify('Category deleted.', 'info');
      await loadAdminData();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const respondFeedback = async (id: string, status: string) => {
    const adminResponse = responseDrafts[id] || '';
    if (!adminResponse.trim()) {
      notify('Enter a response message first.', 'info');
      return;
    }
    try {
      await api.post(`/admin/feedback/${id}/respond`, { adminResponse, status });
      notify('Response sent to customer.', 'success');
      await loadAdminData();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const sendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/admin/announcements', announcement);
      setAnnouncement({ title: '', message: '', audience: 'all' });
      notify(`Announcement delivered to ${data.sentCount} user(s).`, 'success');
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'sellers', label: `Sellers (${stats.pendingSellerApprovals || 0} pending)` },
    { id: 'users', label: `Users (${users.length})` },
    { id: 'products', label: `Products (${products.length})` },
    { id: 'orders', label: `Orders (${orders.length})` },
    { id: 'categories', label: 'Categories' },
    { id: 'feedback', label: `Feedback (${feedback.length})` },
    { id: 'announcements', label: 'Announcements' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-black/[0.07]">
        <div>
          <p className="text-xs font-medium text-[#176B45]">Administrator Console</p>
          <h1 className="mt-1 text-3xl font-semibold text-[#242424]">Marketplace Governance</h1>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-black/[0.12] hover:bg-neutral-50 cursor-pointer self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>

      <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
              tab === t.id
                ? 'bg-[#176B45] text-white'
                : 'bg-white text-neutral-700 border border-black/[0.08] hover:border-[#176B45]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Customers', value: stats.totalCustomers ?? 0 },
              { label: 'Total Sellers', value: stats.totalSellers ?? 0 },
              { label: 'Pending Seller Approvals', value: stats.pendingSellerApprovals ?? 0 },
              { label: 'Total Products', value: stats.totalProducts ?? 0 },
              { label: 'Total Orders', value: stats.totalOrders ?? 0 },
              { label: 'Total Feedback', value: stats.totalFeedback ?? 0 },
              { label: 'Pending Feedback', value: stats.pendingFeedback ?? 0 },
              { label: 'Gross Order Volume', value: formatCurrency(stats.grossRevenue ?? 0) },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white rounded-xl p-5 border border-black/[0.06]">
                <p className="text-xs text-neutral-500">{kpi.label}</p>
                <p className="mt-2 text-2xl font-semibold text-[#242424] tabular-nums">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white rounded-xl p-6 border border-black/[0.06]">
              <h2 className="text-lg font-semibold text-[#242424]">Order Status Distribution</h2>
              <div className="mt-4 space-y-2.5 text-sm">
                {Object.entries(statusDist).map(([label, count]) => (
                  <div key={label} className="flex items-center justify-between border-b border-black/[0.04] pb-2">
                    <span className="text-neutral-700">{label}</span>
                    <span className="font-semibold tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 bg-white rounded-xl p-6 border border-black/[0.06]">
              <h2 className="text-lg font-semibold text-[#242424]">Recent Marketplace Activity</h2>
              {activity.length === 0 ? (
                <p className="mt-4 text-sm text-neutral-500">No recent records yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-black/[0.05] text-sm">
                  {activity.map((item) => (
                    <li key={item.id} className="py-2.5 flex items-start justify-between gap-4">
                      <span className="text-neutral-700">{item.summary}</span>
                      <span className="text-xs text-neutral-500 whitespace-nowrap tabular-nums">
                        {formatDate(item.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {integrations && (
            <div className="bg-white rounded-xl p-6 border border-black/[0.06]">
              <h2 className="text-base font-semibold text-[#242424]">Environment Configuration Summary</h2>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-neutral-700">
                <p><strong>Database:</strong> {integrations.databaseLabel}</p>
                <p><strong>Gemini AI:</strong> {integrations.geminiConfigured ? 'Configured (server key active)' : 'Not configured (rule-based fallback active)'}</p>
                <p><strong>Image Uploads:</strong> {integrations.cloudinaryConfigured ? 'Cloudinary connected' : 'Local uploads/ directory'}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'sellers' && (
        <div className="mt-8 space-y-3">
          {sellers.map((s) => (
            <div key={s._id} className="bg-white rounded-xl p-5 border border-black/[0.06] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-[#242424] font-sans">{s.businessName}</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {s.city} ({s.pincode}) · {s.contactEmail} · Status: <strong className="capitalize text-[#176B45]">{s.approvalStatus}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => updateSellerStatus(s._id, 'approved')} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#176B45] text-white cursor-pointer">
                  Approve
                </button>
                <button type="button" onClick={() => updateSellerStatus(s._id, 'rejected')} className="px-3 py-1.5 rounded-lg text-xs font-medium border border-red-200 text-red-700 cursor-pointer">
                  Reject
                </button>
                <button type="button" onClick={() => updateSellerStatus(s._id, 'suspended')} className="px-3 py-1.5 rounded-lg text-xs font-medium border border-black/[0.12] text-neutral-700 cursor-pointer">
                  Suspend
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="mt-8 bg-white rounded-xl border border-black/[0.06] overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-neutral-500 border-b border-black/[0.07]">
              <tr>
                <th className="p-4 font-medium">Name</th>
                <th className="p-4 font-medium">Email</th>
                <th className="p-4 font-medium">Role</th>
                <th className="p-4 font-medium">Account</th>
                <th className="p-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="p-4 font-medium text-[#242424]">{u.name}</td>
                  <td className="p-4 text-neutral-600">{u.email}</td>
                  <td className="p-4 capitalize">{u.role}</td>
                  <td className="p-4">{u.isActive ? 'Active' : 'Deactivated'}</td>
                  <td className="p-4 text-right">
                    {u._id !== user._id && (
                      <button type="button" onClick={() => toggleUserActive(u)} className="text-xs font-medium text-[#176B45] hover:underline cursor-pointer">
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'products' && (
        <div className="mt-8 space-y-3">
          {products.map((p) => (
            <div key={p._id} className="bg-white rounded-xl p-4 border border-black/[0.06] flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#242424]">{p.name}</p>
                <p className="text-xs text-neutral-500 tabular-nums">
                  {p.sellerName} · {p.categoryName} · {formatCurrency(p.price)} · Stock: {p.stock}
                </p>
              </div>
              <button type="button" onClick={() => setProdDeleteTarget(p)} className="p-2 text-neutral-500 hover:text-red-700 cursor-pointer" aria-label="Remove product">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div className="mt-8 space-y-3">
          {orders.length === 0 ? (
            <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">No orders yet.</p>
          ) : (
            orders.map((o) => (
              <div key={o._id} className="bg-white rounded-xl p-5 border border-black/[0.06] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#242424] tabular-nums">{o.orderNumber} · {formatCurrency(o.total)}</p>
                  <p className="text-xs text-neutral-500">{formatDate(o.createdAt)} · {o.shippingAddress.recipientName}, {o.shippingAddress.city}</p>
                </div>
                <select
                  aria-label={`Admin order status ${o.orderNumber}`}
                  value={o.overallStatus}
                  onChange={(e) => updateOrderStatus(o._id, e.target.value as OrderStatus)}
                  className="rounded-lg border border-black/[0.15] bg-white px-3 py-1.5 text-xs font-medium"
                >
                  {['Pending', 'Confirmed', 'Processing', 'Shipped / Ready for Pickup', 'Delivered', 'Cancelled'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'categories' && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form onSubmit={addCategory} className="lg:col-span-4 bg-white rounded-xl p-5 border border-black/[0.06] space-y-3">
            <h2 className="text-base font-semibold text-[#242424]">Add Category</h2>
            <input required placeholder="Category name" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            <textarea rows={2} placeholder="Short description" value={newCat.description} onChange={(e) => setNewCat({ ...newCat, description: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            <button type="submit" className="w-full py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white cursor-pointer">Create Category</button>
          </form>
          <div className="lg:col-span-8 space-y-2.5">
            {categories.map((c) => (
              <div key={c._id} className="bg-white rounded-xl p-4 border border-black/[0.06] flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#242424]">{c.name}</p>
                  <p className="text-xs text-neutral-500">{c.description} · {c.productCount ?? 0} product(s)</p>
                </div>
                <button type="button" onClick={() => removeCategory(c._id)} className="text-xs text-red-700 hover:underline cursor-pointer">
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'feedback' && (
        <div className="mt-8 space-y-4">
          {feedback.length === 0 ? (
            <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">No customer feedback submitted yet.</p>
          ) : (
            feedback.map((f) => (
              <div key={f._id} className="bg-white rounded-xl p-5 border border-black/[0.06] space-y-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="text-xs text-neutral-500">{f.category} · {f.rating}/5 · {f.userName} ({f.userEmail})</p>
                    <h3 className="text-base font-semibold text-[#242424] font-sans">{f.subject}</h3>
                  </div>
                  <span className="text-xs font-semibold text-[#176B45]">{f.status}</span>
                </div>
                <p className="text-sm text-neutral-700">{f.message}</p>
                {f.adminResponse && (
                  <p className="text-xs bg-[#E8F5EC] rounded-lg p-3"><strong>Sent response:</strong> {f.adminResponse}</p>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    placeholder="Write administrator response..."
                    value={responseDrafts[f._id] || ''}
                    onChange={(e) => setResponseDrafts((prev) => ({ ...prev, [f._id]: e.target.value }))}
                    className="flex-1 rounded-lg border border-black/[0.12] px-3 py-2 text-sm"
                  />
                  <button type="button" onClick={() => respondFeedback(f._id, 'Resolved')} className="px-4 py-2 rounded-lg text-xs font-medium bg-[#176B45] text-white cursor-pointer whitespace-nowrap">
                    Respond &amp; Resolve
                  </button>
                  <button type="button" onClick={() => respondFeedback(f._id, 'In Review')} className="px-4 py-2 rounded-lg text-xs font-medium border border-[#176B45] text-[#176B45] cursor-pointer whitespace-nowrap">
                    Mark In Review
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'announcements' && (
        <form onSubmit={sendAnnouncement} className="mt-8 max-w-xl bg-white rounded-xl p-6 border border-black/[0.06] space-y-4">
          <h2 className="text-lg font-semibold text-[#242424]">Send Persistent Notification Announcement</h2>
          <input required placeholder="Announcement title" value={announcement.title} onChange={(e) => setAnnouncement({ ...announcement, title: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
          <textarea required rows={3} placeholder="Message body..." value={announcement.message} onChange={(e) => setAnnouncement({ ...announcement, message: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
          <select value={announcement.audience} onChange={(e) => setAnnouncement({ ...announcement, audience: e.target.value })} className="w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm">
            <option value="all">All Active Users</option>
            <option value="customers">Customers Only</option>
            <option value="sellers">Sellers Only</option>
          </select>
          <button type="submit" className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#176B45] text-white cursor-pointer">
            Broadcast Notification
          </button>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(prodDeleteTarget)}
        title="Remove product?"
        description={`"${prodDeleteTarget?.name}" will be deleted from the marketplace.`}
        confirmLabel="Remove"
        danger
        onConfirm={deleteProduct}
        onCancel={() => setProdDeleteTarget(null)}
      />
    </div>
  );
}
