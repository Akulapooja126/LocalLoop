import { useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, X, Package } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatCurrency } from '../services/api';

export function CartDrawer() {
  const { cart, drawerOpen, closeDrawer, updateQuantity, removeItem } = useCart();
  const navigate = useNavigate();

  if (!drawerOpen) return null;

  return (
    <div className="fixed inset-0 z-[90] flex justify-end bg-black/35" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div className="flex-1" onClick={closeDrawer} />
      <aside className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-black/[0.07] flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-[#242424]">
            Your Cart <span className="text-sm font-sans text-neutral-500 font-normal tabular-nums">({cart.itemCount})</span>
          </h2>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart drawer"
            className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {cart.items.length === 0 ? (
            <div className="py-16 text-center">
              <Package className="w-10 h-10 text-neutral-300 mx-auto mb-3" strokeWidth={1.5} />
              <p className="text-sm font-medium text-[#242424]">Your cart is empty</p>
              <p className="mt-1 text-xs text-neutral-500">
                Explore nearby sellers to add local goods.
              </p>
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  navigate('/products');
                }}
                className="mt-5 px-4 py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white hover:bg-[#125638] cursor-pointer"
              >
                Browse Products
              </button>
            </div>
          ) : (
            cart.items.map((item) => (
              <div key={item._id} className="flex gap-4 pb-4 border-b border-black/[0.06]">
                <div className="w-20 h-20 rounded-lg bg-[#EFF4F0] overflow-hidden shrink-0 flex items-center justify-center">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Package className="w-6 h-6 text-[#176B45]/50" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#242424] truncate">{item.name}</p>
                  <p className="text-xs text-neutral-500 truncate mt-0.5">{item.sellerName}</p>
                  <p className="text-xs font-medium text-[#242424] tabular-nums mt-1">
                    {formatCurrency(item.price)} each · {item.stock} available
                  </p>

                  <div className="mt-2.5 flex items-center justify-between">
                    <div className="inline-flex items-center border border-neutral-200 rounded-lg">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={item.quantity <= 1}
                        onClick={() => updateQuantity(item._id, item.quantity - 1)}
                        className="p-1.5 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-xs font-semibold tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={item.quantity >= item.stock}
                        onClick={() => updateQuantity(item._id, item.quantity + 1)}
                        className="p-1.5 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-[#242424] tabular-nums">
                        {formatCurrency(item.lineTotal)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeItem(item._id)}
                        className="text-neutral-400 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="px-6 py-5 border-t border-black/[0.07] bg-[#F8FAF8]">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium">{formatCurrency(cart.subtotal)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Local delivery</span>
                <span className="tabular-nums font-medium">
                  {cart.deliveryFee === 0 ? 'Free' : formatCurrency(cart.deliveryFee)}
                </span>
              </div>
              {cart.subtotal < 999 && (
                <p className="text-xs text-[#176B45]">
                  Add {formatCurrency(999 - cart.subtotal)} more for free neighborhood delivery.
                </p>
              )}
              <div className="flex justify-between text-base font-semibold text-[#242424] pt-2 border-t border-black/[0.06]">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(cart.total)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                closeDrawer();
                navigate('/checkout');
              }}
              className="mt-4 w-full py-3 rounded-lg text-sm font-semibold bg-[#176B45] text-white hover:bg-[#125638] transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
