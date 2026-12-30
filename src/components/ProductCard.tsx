import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Package } from 'lucide-react';
import type { Product } from '../types';
import { formatCurrency } from '../services/api';
import { useCart } from '../context/CartContext';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { addToCart, toggleWishlist, wishlistIds } = useCart();
  const [imgFailed, setImgFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const isSaved = wishlistIds.includes(product._id);
  const primaryImage = product.images?.[0];

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setAdding(true);
    await addToCart(product._id, 1);
    setAdding(false);
  };

  const handleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await toggleWishlist(product._id);
  };

  return (
    <Link
      to={`/products/${product._id}`}
      className="group flex flex-col bg-white rounded-xl overflow-hidden border border-black/[0.06] transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[4/3] bg-[#EFF4F0] overflow-hidden">
        {primaryImage && !imgFailed ? (
          <img
            src={primaryImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#E8F5EC] to-[#F3EFE8] text-[#176B45] p-6 text-center">
            <Package className="w-8 h-8 opacity-65 mb-2" strokeWidth={1.5} />
            <span className="text-xs font-medium text-[#242424]/75 line-clamp-2">
              {product.categoryName || 'Local Craft'}
            </span>
          </div>
        )}

        <button
          type="button"
          aria-label={isSaved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          onClick={handleWishlist}
          className={`absolute top-3 right-3 h-9 w-9 rounded-full flex items-center justify-center bg-white/95 shadow-sm transition-colors cursor-pointer ${
            isSaved ? 'text-[#B91C1C]' : 'text-neutral-600 hover:text-[#176B45]'
          }`}
        >
          <Heart className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} strokeWidth={1.75} />
        </button>
      </div>

      <div className="flex flex-col flex-1 p-4">
        <div className="flex items-center gap-1.5 text-xs text-neutral-500 truncate">
          <span className="truncate">{product.categoryName || 'Local Product'}</span>
          {product.distanceKm != null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums whitespace-nowrap">{product.distanceKm} km away</span>
            </>
          )}
        </div>

        <h3 className="mt-1.5 text-[15px] font-semibold text-[#242424] leading-snug line-clamp-2 font-sans">
          {product.name}
        </h3>

        <p className="mt-1 text-xs text-neutral-500 truncate">
          {product.sellerName}
          {product.sellerNeighborhood ? ` · ${product.sellerNeighborhood}` : product.sellerCity ? ` · ${product.sellerCity}` : ''}
        </p>

        <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-black/[0.05]">
          <div className="flex flex-col">
            <span className="text-[15px] font-semibold text-[#242424] tabular-nums">
              {formatCurrency(product.price)}
            </span>
            <span className="text-[11px] text-neutral-500 tabular-nums">
              {product.stock > 0
                ? product.ratingCount > 0
                  ? `${product.ratingAvg.toFixed(1)} rating · ${product.stock} in stock`
                  : `${product.stock} in stock`
                : 'Out of stock'}
            </span>
          </div>

          <button
            type="button"
            disabled={product.stock <= 0 || adding}
            onClick={handleQuickAdd}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#E8F5EC] text-[#176B45] hover:bg-[#176B45] hover:text-white transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.75} />
            {adding ? 'Adding' : product.stock > 0 ? 'Add' : 'Sold Out'}
          </button>
        </div>
      </div>
    </Link>
  );
}
