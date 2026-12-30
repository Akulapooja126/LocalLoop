import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Pencil, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { api, extractErrorMessage, formatCurrency, formatDate } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Category, OrderStatus, Product, Seller, SellerOrderView } from '../types';

type Tab = 'overview' | 'products' | 'orders' | 'profile';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped / Ready for Pickup',
  'Delivered',
  'Cancelled',
];

export function SellerDashboardPage() {
  const navigate = useNavigate();
  const { user, seller: authSeller, loading: authLoading, refreshMe, logout } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<Tab>('overview');
  const [seller, setSeller] = useState<Seller | null>(authSeller);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<SellerOrderView[]>([]);

  // Product editor state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pForm, setPForm] = useState({
    name: '',
    description: '',
    aiDetails: '',
    categoryId: '',
    price: '',
    stock: '',
    tags: '',
    isAvailable: true,
    isFeatured: false,
    images: [] as string[],
  });
  const [uploadingImages, setUploadingImages] = useState(false);
  const [aiDescBusy, setAiDescBusy] = useState(false);
  const [aiCatBusy, setAiCatBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  // Seller profile state
  const [sForm, setSForm] = useState({
    businessName: '',
    description: '',
    contactPhone: '',
    address: '',
    neighborhood: '',
    city: '',
    pincode: '',
    lat: '',
    lng: '',
  });

  const loadData = async () => {
    try {
      const [sRes, cRes, pRes, oRes] = await Promise.all([
        api.get('/sellers/me'),
        api.get('/categories'),
        api.get('/products/mine'),
        api.get('/seller/orders'),
      ]);
      if (sRes.data.seller) {
        const s: Seller = sRes.data.seller;
        setSeller(s);
        setSForm({
          businessName: s.businessName,
          description: s.description,
          contactPhone: s.contactPhone,
          address: s.address,
          neighborhood: s.neighborhood,
          city: s.city,
          pincode: s.pincode,
          lat: s.location?.coordinates?.[1] ? String(s.location.coordinates[1]) : '',
          lng: s.location?.coordinates?.[0] ? String(s.location.coordinates[0]) : '',
        });
      }
      if (cRes.data.categories) {
        setCategories(cRes.data.categories);
        setPForm((prev) => ({
          ...prev,
          categoryId: prev.categoryId || cRes.data.categories[0]?._id || '',
        }));
      }
      setProducts(pRes.data.products || []);
      setOrders(oRes.data.orders || []);
    } catch {
      // handled per state
    }
  };

  useEffect(() => {
    if (user?.role === 'seller') {
      void loadData();
    }
  }, [user]);

  if (authLoading) {
    return <div className="max-w-6xl mx-auto px-4 py-16 text-sm text-neutral-500">Loading seller dashboard...</div>;
  }

  if (!user || user.role !== 'seller') {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-[#242424]">Seller Access Required</h1>
        <p className="mt-2 text-sm text-neutral-600">Sign in with a seller account or register your neighborhood business.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/login" className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[#176B45] text-white">Sign In</Link>
          <Link to="/seller/register" className="px-5 py-2.5 rounded-lg text-sm font-medium border border-[#176B45] text-[#176B45]">Register Seller</Link>
        </div>
      </div>
    );
  }

  const pendingOrders = orders.filter((o) => o.fulfilmentGroup.status === 'Pending').length;
  const completedOrders = orders.filter((o) => o.fulfilmentGroup.status === 'Delivered').length;
  const revenue = orders
    .filter((o) => o.fulfilmentGroup.status !== 'Cancelled')
    .reduce((sum, o) => sum + o.fulfilmentGroup.subtotal, 0);
  const lowStockCount = products.filter((p) => p.stock <= 5).length;

  const resetProductForm = () => {
    setEditingProductId(null);
    setAiNotice('');
    setPForm({
      name: '',
      description: '',
      aiDetails: '',
      categoryId: categories[0]?._id || '',
      price: '',
      stock: '',
      tags: '',
      isAvailable: true,
      isFeatured: false,
      images: [],
    });
  };

  const handleEditProduct = (p: Product) => {
    setEditingProductId(p._id);
    setAiNotice('');
    setPForm({
      name: p.name,
      description: p.description,
      aiDetails: '',
      categoryId: p.categoryId,
      price: String(p.price),
      stock: String(p.stock),
      tags: (p.tags || []).join(', '),
      isAvailable: p.isAvailable,
      isFeatured: p.isFeatured,
      images: p.images || [],
    });
    setTab('products');
  };

  const handleUploadImages = async (files: FileList) => {
    setUploadingImages(true);
    try {
      const fd = new FormData();
      Array.from(files).slice(0, 5).forEach((f) => fd.append('images', f));
      const { data } = await api.post('/uploads/images', fd);
      if (data.success && data.urls) {
        setPForm((prev) => ({ ...prev, images: [...prev.images, ...data.urls].slice(0, 5) }));
        notify(
          `Uploaded ${data.urls.length} image(s) via ${data.storage === 'cloudinary' ? 'Cloudinary' : 'local storage'}.`,
          'success'
        );
      }
    } catch (err) {
      notify(extractErrorMessage(err, 'Image upload failed.'), 'error');
    } finally {
      setUploadingImages(false);
    }
  };

  const handleGenerateDescription = async () => {
    if (!pForm.name.trim()) {
      notify('Enter a product name first.', 'info');
      return;
    }
    setAiNotice('');
    setAiDescBusy(true);
    try {
      const catName = categories.find((c) => c._id === pForm.categoryId)?.name || 'Local Product';
      const { data } = await api.post('/ai/generate-description', {
        name: pForm.name,
        category: catName,
        details: pForm.aiDetails || pForm.description || pForm.name,
      });
      if (data.success && data.description) {
        setPForm((prev) => ({ ...prev, description: data.description }));
        notify('AI description generated. Review and edit before saving.', 'success');
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'AI description generator is currently unavailable.');
      setAiNotice(msg);
      notify(msg, 'error');
    } finally {
      setAiDescBusy(false);
    }
  };

  const handleSuggestCategory = async () => {
    if (!pForm.name.trim() || !pForm.description.trim()) {
      notify('Enter both product name and description first.', 'info');
      return;
    }
    setAiNotice('');
    setAiCatBusy(true);
    try {
      const { data } = await api.post('/ai/suggest-category', {
        name: pForm.name,
        description: pForm.description,
      });
      if (data.success && data.categoryId) {
        setPForm((prev) => ({ ...prev, categoryId: data.categoryId }));
        setAiNotice(`Suggested category: ${data.categoryName} — ${data.confidenceReason}`);
        notify(`Suggested: ${data.categoryName}`, 'success');
      }
    } catch (err) {
      const msg = extractErrorMessage(err, 'AI category suggestion unavailable.');
      setAiNotice(msg);
      notify(msg, 'error');
    } finally {
      setAiCatBusy(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: pForm.name,
        description: pForm.description,
        categoryId: pForm.categoryId,
        price: Number(pForm.price),
        stock: Number(pForm.stock),
        images: pForm.images,
        isAvailable: pForm.isAvailable,
        isFeatured: pForm.isFeatured,
        tags: pForm.tags.split(',').map((t) => t.trim()).filter(Boolean),
      };
      if (editingProductId) {
        await api.put(`/products/${editingProductId}`, payload);
        notify('Product updated.', 'success');
      } else {
        await api.post('/products', payload);
        notify('Product published!', 'success');
      }
      resetProductForm();
      await loadData();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not save product.'), 'error');
    }
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/products/${deleteTarget._id}`);
      notify('Product removed.', 'info');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not delete product.'), 'error');
    }
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await api.put(`/orders/${orderId}/status`, { status });
      notify(`Order marked ${status}.`, 'success');
      await loadData();
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not update order status.'), 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/sellers/profile', {
        ...sForm,
        lat: sForm.lat ? Number(sForm.lat) : undefined,
        lng: sForm.lng ? Number(sForm.lng) : undefined,
      });
      await loadData();
      await refreshMe();
      notify('Seller storefront updated.', 'success');
    } catch (err) {
      notify(extractErrorMessage(err, 'Could not update profile.'), 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-black/[0.07]">
        <div>
          <p className="text-xs font-medium text-[#176B45]">
            Seller Dashboard · Status: <span className="capitalize">{seller?.approvalStatus || 'pending'}</span>
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-[#242424]">
            {seller?.businessName || user.name}
          </h1>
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

      {seller && seller.approvalStatus !== 'approved' && (
        <div className="mt-6 rounded-xl bg-amber-50 border border-amber-200 px-5 py-4 text-sm text-amber-900">
          Your storefront status is currently <strong className="capitalize">{seller.approvalStatus}</strong>.
          {seller.approvalStatus === 'pending' && ' An administrator must approve your account before new products can be published.'}
          {seller.rejectionReason && ` Reason: ${seller.rejectionReason}`}
        </div>
      )}

      {/* Tabs */}
      <div className="mt-6 flex items-center gap-2 overflow-x-auto pb-2">
        {(['overview', 'products', 'orders', 'profile'] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
              tab === t
                ? 'bg-[#176B45] text-white'
                : 'bg-white text-neutral-700 border border-black/[0.08] hover:border-[#176B45]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { label: 'Total Products', value: String(products.length) },
              { label: 'Total Orders', value: String(orders.length) },
              { label: 'Pending Orders', value: String(pendingOrders) },
              { label: 'Delivered Orders', value: String(completedOrders) },
              { label: 'Recorded Revenue', value: formatCurrency(revenue) },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white rounded-xl p-5 border border-black/[0.06]">
                <p className="text-xs text-neutral-500">{kpi.label}</p>
                <p className="mt-2 text-2xl font-semibold text-[#242424] tabular-nums">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl p-6 border border-black/[0.06]">
            <h2 className="text-lg font-semibold text-[#242424]">Stock Summary</h2>
            <p className="mt-1 text-sm text-neutral-600 tabular-nums">
              {lowStockCount} product(s) currently have 5 or fewer units left.
            </p>
            {products.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-neutral-500 border-b border-black/[0.07]">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Product</th>
                      <th className="py-2 pr-4 font-medium">Price</th>
                      <th className="py-2 pr-4 font-medium">Stock</th>
                      <th className="py-2 font-medium">Availability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05]">
                    {products.slice(0, 8).map((p) => (
                      <tr key={p._id}>
                        <td className="py-3 pr-4 font-medium text-[#242424]">{p.name}</td>
                        <td className="py-3 pr-4 tabular-nums">{formatCurrency(p.price)}</td>
                        <td className={`py-3 pr-4 tabular-nums font-medium ${p.stock <= 5 ? 'text-amber-700' : 'text-neutral-700'}`}>{p.stock}</td>
                        <td className="py-3 text-xs text-neutral-600">{p.isAvailable ? 'Active' : 'Hidden'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form onSubmit={handleSaveProduct} className="lg:col-span-5 bg-white rounded-2xl p-6 border border-black/[0.06] space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#242424]">
                {editingProductId ? 'Edit Product' : 'Add New Product'}
              </h2>
              {editingProductId && (
                <button type="button" onClick={resetProductForm} className="text-xs text-neutral-600 hover:underline cursor-pointer">
                  Cancel edit
                </button>
              )}
            </div>

            <div>
              <label htmlFor="p-name" className="block text-xs font-medium text-neutral-700 mb-1">Product name</label>
              <input id="p-name" required value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            </div>

            <div>
              <label htmlFor="p-ai-details" className="block text-xs font-medium text-neutral-700 mb-1">Key details for AI description (optional)</label>
              <input id="p-ai-details" value={pForm.aiDetails} onChange={(e) => setPForm({ ...pForm, aiDetails: e.target.value })} placeholder="Material, origin, size, handmade method..." className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={aiDescBusy}
                  onClick={handleGenerateDescription}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#E8F5EC] text-[#176B45] hover:bg-[#176B45] hover:text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiDescBusy ? 'Generating...' : 'AI Write Description'}
                </button>
                <button
                  type="button"
                  disabled={aiCatBusy}
                  onClick={handleSuggestCategory}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#176B45]/30 text-[#176B45] hover:bg-[#E8F5EC] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {aiCatBusy ? 'Suggesting...' : 'AI Suggest Category'}
                </button>
              </div>
              {aiNotice && <p className="mt-2 text-xs text-neutral-700 bg-[#F8FAF8] rounded-lg px-3 py-2 border border-black/[0.06]">{aiNotice}</p>}
            </div>

            <div>
              <label htmlFor="p-desc" className="block text-xs font-medium text-neutral-700 mb-1">Description</label>
              <textarea id="p-desc" required minLength={10} rows={4} value={pForm.description} onChange={(e) => setPForm({ ...pForm, description: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            </div>

            <div>
              <label htmlFor="p-cat" className="block text-xs font-medium text-neutral-700 mb-1">Category</label>
              <select id="p-cat" value={pForm.categoryId} onChange={(e) => setPForm({ ...pForm, categoryId: e.target.value })} className="w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm">
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="p-price" className="block text-xs font-medium text-neutral-700 mb-1">Price (₹)</label>
                <input id="p-price" type="number" min={1} step="0.01" required value={pForm.price} onChange={(e) => setPForm({ ...pForm, price: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums" />
              </div>
              <div>
                <label htmlFor="p-stock" className="block text-xs font-medium text-neutral-700 mb-1">Stock quantity</label>
                <input id="p-stock" type="number" min={0} required value={pForm.stock} onChange={(e) => setPForm({ ...pForm, stock: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums" />
              </div>
            </div>

            <div>
              <label htmlFor="p-tags" className="block text-xs font-medium text-neutral-700 mb-1">Tags (comma-separated)</label>
              <input id="p-tags" value={pForm.tags} onChange={(e) => setPForm({ ...pForm, tags: e.target.value })} placeholder="handmade, organic, gift" className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            </div>

            <div>
              <span className="block text-xs font-medium text-neutral-700 mb-1">Product images (max 5)</span>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-dashed border-black/[0.2] text-xs font-medium text-neutral-700 hover:border-[#176B45] cursor-pointer">
                <Upload className="w-4 h-4 text-[#176B45]" />
                {uploadingImages ? 'Uploading...' : 'Upload images'}
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => { if (e.target.files?.length) void handleUploadImages(e.target.files); }} />
              </label>
              {pForm.images.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {pForm.images.map((url, idx) => (
                    <div key={url + idx} className="relative w-14 h-14 rounded-lg overflow-hidden border border-black/[0.08]">
                      <img src={url} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      <button
                        type="button"
                        onClick={() => setPForm((prev) => ({ ...prev, images: prev.images.filter((_, i) => i !== idx) }))}
                        className="absolute top-0 right-0 bg-black/70 text-white text-[10px] px-1 cursor-pointer"
                        aria-label="Remove image"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-6 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={pForm.isAvailable} onChange={(e) => setPForm({ ...pForm, isAvailable: e.target.checked })} className="accent-[#176B45]" />
                Available
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={pForm.isFeatured} onChange={(e) => setPForm({ ...pForm, isFeatured: e.target.checked })} className="accent-[#176B45]" />
                Featured
              </label>
            </div>

            <button
              type="submit"
              disabled={seller?.approvalStatus !== 'approved'}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold bg-[#176B45] text-white hover:bg-[#125638] cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-4 h-4" />
              {editingProductId ? 'Update Product' : 'Publish Product'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {products.length === 0 ? (
              <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">No products added yet.</p>
            ) : (
              products.map((p) => (
                <div key={p._id} className="bg-white rounded-xl p-4 border border-black/[0.06] flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#242424] font-sans truncate">{p.name}</h3>
                    <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                      {p.categoryName} · {formatCurrency(p.price)} · {p.stock} in stock · {p.isAvailable ? 'Active' : 'Hidden'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" onClick={() => handleEditProduct(p)} className="p-2 rounded-lg border border-black/[0.08] text-neutral-700 hover:text-[#176B45] cursor-pointer" aria-label="Edit product">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(p)} className="p-2 rounded-lg border border-black/[0.08] text-neutral-700 hover:text-red-700 cursor-pointer" aria-label="Delete product">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="mt-8 space-y-4">
          {orders.length === 0 ? (
            <p className="text-sm text-neutral-500 bg-white rounded-xl p-8 border border-black/[0.06]">No customer orders received yet.</p>
          ) : (
            orders.map((ord) => (
              <div key={ord._id} className="bg-white rounded-2xl p-6 border border-black/[0.06] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#242424] tabular-nums">{ord.orderNumber}</p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {formatDate(ord.createdAt)} · Customer: {ord.customerName} ({ord.customerPhone})
                    </p>
                    <p className="text-xs text-neutral-500">
                      Deliver to: {ord.deliveryLine1}, {ord.deliveryCity} — {ord.deliveryPincode}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-[#242424] tabular-nums">
                      {formatCurrency(ord.fulfilmentGroup.subtotal)}
                    </span>
                    <select
                      aria-label={`Order status for ${ord.orderNumber}`}
                      value={ord.fulfilmentGroup.status}
                      onChange={(e) => handleOrderStatus(ord._id, e.target.value as OrderStatus)}
                      className="rounded-lg border border-black/[0.15] bg-white px-3 py-1.5 text-xs font-medium"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="border-t border-black/[0.05] pt-3 space-y-1 text-sm">
                  {ord.fulfilmentGroup.items.map((it) => (
                    <div key={it.productId} className="flex justify-between">
                      <span className="text-neutral-700">{it.nameSnapshot} × {it.quantity}</span>
                      <span className="tabular-nums">{formatCurrency(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="mt-8 max-w-2xl bg-white rounded-2xl p-6 border border-black/[0.06] space-y-4">
          <h2 className="text-lg font-semibold text-[#242424]">Business Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required placeholder="Business name" value={sForm.businessName} onChange={(e) => setSForm({ ...sForm, businessName: e.target.value })} className="rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            <input placeholder="Phone" value={sForm.contactPhone} onChange={(e) => setSForm({ ...sForm, contactPhone: e.target.value })} className="rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
          </div>
          <textarea rows={3} placeholder="Description" value={sForm.description} onChange={(e) => setSForm({ ...sForm, description: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
          <input required placeholder="Street address" value={sForm.address} onChange={(e) => setSForm({ ...sForm, address: e.target.value })} className="w-full rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input placeholder="Neighborhood" value={sForm.neighborhood} onChange={(e) => setSForm({ ...sForm, neighborhood: e.target.value })} className="rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            <input required placeholder="City" value={sForm.city} onChange={(e) => setSForm({ ...sForm, city: e.target.value })} className="rounded-lg border border-black/[0.12] px-3 py-2 text-sm" />
            <input required placeholder="PIN code" value={sForm.pincode} onChange={(e) => setSForm({ ...sForm, pincode: e.target.value })} className="rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input type="number" step="any" placeholder="Latitude" value={sForm.lat} onChange={(e) => setSForm({ ...sForm, lat: e.target.value })} className="rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums" />
            <input type="number" step="any" placeholder="Longitude" value={sForm.lng} onChange={(e) => setSForm({ ...sForm, lng: e.target.value })} className="rounded-lg border border-black/[0.12] px-3 py-2 text-sm tabular-nums" />
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#176B45] text-white cursor-pointer">
            Save Storefront Profile
          </button>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this product?"
        description={`"${deleteTarget?.name}" will be permanently removed from your storefront.`}
        confirmLabel="Delete Product"
        danger
        onConfirm={handleDeleteProduct}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
