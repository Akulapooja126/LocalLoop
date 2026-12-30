import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="bg-white border-t border-black/[0.07] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        <div>
          <span className="font-display text-2xl font-semibold text-[#176B45]">LocalLoop</span>
          <p className="mt-3 text-sm text-neutral-600 leading-relaxed max-w-xs">
            Discover Local. Support Local. Grow Together. A hyperlocal marketplace connecting
            neighborhood makers and buyers.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-[#242424]">Marketplace</h4>
          <ul className="mt-3 space-y-2.5 text-sm text-neutral-600">
            <li><Link to="/products" className="hover:text-[#176B45]">Browse Products</Link></li>
            <li><Link to="/nearby" className="hover:text-[#176B45]">Nearby Map</Link></li>
            <li><Link to="/sellers" className="hover:text-[#176B45]">Local Sellers</Link></li>
            <li><Link to="/feedback" className="hover:text-[#176B45]">Submit Feedback</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-[#242424]">Accounts</h4>
          <ul className="mt-3 space-y-2.5 text-sm text-neutral-600">
            <li><Link to="/login" className="hover:text-[#176B45]">Customer Sign In</Link></li>
            <li><Link to="/register" className="hover:text-[#176B45]">Create Account</Link></li>
            <li><Link to="/seller/register" className="hover:text-[#176B45]">Register as a Seller</Link></li>
            <li><Link to="/admin" className="hover:text-[#176B45]">Administrator Portal</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-[#242424]">Contact</h4>
          <p className="mt-3 text-sm text-neutral-600">community@localloop.local</p>
          <p className="mt-1.5 text-sm text-neutral-600">Bengaluru Neighborhood Network</p>
          <p className="mt-3 text-xs text-neutral-500">
            Demo Payment options are clearly marked and never charge real cards.
          </p>
        </div>
      </div>

      <div className="border-t border-black/[0.06] py-5 text-center text-xs text-neutral-500">
        © {new Date().getFullYear()} LocalLoop Marketplace. All rights reserved.
      </div>
    </footer>
  );
}
