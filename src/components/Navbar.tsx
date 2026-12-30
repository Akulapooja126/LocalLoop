import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export function Navbar() {
  const { user } = useAuth();
  const { cart, openDrawer } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const accountPath =
    user?.role === 'admin' ? '/admin' : user?.role === 'seller' ? '/seller' : '/dashboard';
  const accountLabel =
    user?.role === 'admin' ? 'Admin' : user?.role === 'seller' ? 'Seller Hub' : 'Account';

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 py-1 ${
      isActive
        ? 'text-[#176B45] border-[#176B45]'
        : 'text-[#242424]/75 border-transparent hover:text-[#176B45]'
    }`;

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-black/[0.07]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text brand wordmark */}
        <Link
          to="/"
          className="font-display text-2xl font-semibold tracking-tight text-[#176B45] whitespace-nowrap shrink-0"
        >
          LocalLoop
        </Link>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          <NavLink to="/" end className={linkClass}>
            Discover
          </NavLink>
          <NavLink to="/products" className={linkClass}>
            Products
          </NavLink>
          <NavLink to="/nearby" className={linkClass}>
            Nearby
          </NavLink>
          <NavLink to="/sellers" className={linkClass}>
            Sellers
          </NavLink>
          <NavLink to="/feedback" className={linkClass}>
            Feedback
          </NavLink>
        </nav>

        {/* Zone 3: Primary action + compact cart */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Open shopping cart with ${cart.itemCount} items`}
            className="relative inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#242424] rounded-lg hover:bg-[#E8F5EC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
            <span className="tabular-nums text-xs font-semibold">{cart.itemCount}</span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => navigate(accountPath)}
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white hover:bg-[#125638] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {accountLabel}
            </button>
          ) : (
            <Link
              to="/login"
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium bg-[#176B45] text-white hover:bg-[#125638] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex items-center justify-center p-2 rounded-lg text-[#242424] hover:bg-neutral-100 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-black/[0.06] bg-white px-4 py-4 flex flex-col gap-3">
          {[
            { to: '/', label: 'Discover' },
            { to: '/products', label: 'Products' },
            { to: '/nearby', label: 'Nearby' },
            { to: '/sellers', label: 'Sellers' },
            { to: '/feedback', label: 'Feedback' },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className="py-2 text-sm font-medium text-[#242424] hover:text-[#176B45] border-b border-black/[0.04]"
            >
              {item.label}
            </Link>
          ))}
          <Link
            to={user ? accountPath : '/login'}
            onClick={() => setMobileOpen(false)}
            className="mt-2 inline-flex justify-center py-2.5 px-4 rounded-lg text-sm font-medium bg-[#176B45] text-white"
          >
            {user ? accountLabel : 'Sign In'}
          </Link>
        </div>
      )}
    </header>
  );
}
