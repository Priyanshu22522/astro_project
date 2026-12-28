import { Link } from 'react-router';
import { ArrowRight, Heart, Plus } from 'lucide-react';
import { REMEDY_PRODUCTS } from '../../data/catalog';
import { useCart } from '../../context/CartContext';
import { formatInr } from '../../utils/format';
import { BackendPendingNotice } from '../../components/ui/Primitives';

export default function ShopPage() {
  const { addItem, toggleWishlist, isInWishlist } = useCart();

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-16 space-y-10">
      <div className="space-y-3 max-w-2xl">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Celestial Shop
        </p>
        <h1 className="font-serif-display text-4xl sm:text-6xl text-[#f0ece4]">
          Rituals for your <em className="italic text-[#efd18e]">everyday.</em>
        </h1>
        <p className="text-sm text-[#b0b2b9]">
          Hand-selected botanical incense, bath salts, and roll-on oils from the Nakshatra Aura collection.
        </p>
      </div>

      <BackendPendingNotice
        phase="Phase 4 · Catalog, Cart & Orders API"
        title="Preview Catalog Active"
        details="Products shown here match the Nakshatra Aura reference site. Live DB inventory, server-side checkout quotes, and Razorpay payments are scheduled for Phase 4."
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {REMEDY_PRODUCTS.map((product) => {
          const wished = isInWishlist(product.id);
          return (
            <article key={product.id} className="border border-[#dbbc8236] bg-[#16181f] flex flex-col overflow-hidden group">
              <div className="relative aspect-[4/3] overflow-hidden bg-[#1b1d24]">
                <Link to={`/shop/${product.slug}`}>
                  <img
                    src={product.image}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </Link>
                <span className="absolute top-3 left-3 bg-[#131419e0] border border-[#dbbc8244] px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] text-[#efd18e]">
                  {product.tag}
                </span>
                <div className="absolute top-3 right-3 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => toggleWishlist(product)}
                    aria-label={`Save ${product.name} to wishlist`}
                    className={`h-9 w-9 rounded-full border flex items-center justify-center cursor-pointer ${
                      wished
                        ? 'bg-[#efd18e] border-[#efd18e] text-[#15120d]'
                        : 'bg-[#131419cc] border-[#dbbc8250] text-[#f0ece4]'
                    }`}
                  >
                    <Heart className="h-4 w-4" fill={wished ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => addItem(product)}
                    aria-label={`Add ${product.name} to bag`}
                    className="h-9 w-9 rounded-full bg-[#131419cc] border border-[#dbbc8250] text-[#efd18e] flex items-center justify-center hover:bg-[#efd18e] hover:text-[#15120d] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="p-6 flex flex-col flex-1 gap-2">
                <div className="flex items-baseline justify-between gap-2">
                  <Link to={`/shop/${product.slug}`} className="font-serif-display text-2xl text-[#f0ece4] hover:text-[#efd18e]">
                    {product.name}
                  </Link>
                  <div className="text-right">
                    <span className="text-base text-[#efd18e]">{formatInr(product.price)}</span>
                    <span className="block text-[11px] text-[#88837a] line-through">
                      {formatInr(product.mrp)}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-[#d7d1c7]">{product.subtitle}</p>
                <p className="text-xs text-[#88837a] mb-3">{product.detail}</p>
                <div className="mt-auto flex gap-2">
                  <button
                    type="button"
                    onClick={() => addItem(product)}
                    className="btn-gold flex-1 py-3 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    Add to shield <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <Link
                    to={`/shop/${product.slug}`}
                    className="btn-outline-gold px-4 py-3 inline-flex items-center"
                  >
                    View
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
