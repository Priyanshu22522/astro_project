import { Link, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, Check, Heart } from 'lucide-react';
import { REMEDY_PRODUCTS } from '../../data/catalog';
import { useCart } from '../../context/CartContext';
import { formatInr } from '../../utils/format';
import { BackendPendingNotice, EmptyState } from '../../components/ui/Primitives';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const { addItem, toggleWishlist, isInWishlist } = useCart();
  const product = REMEDY_PRODUCTS.find((p) => p.slug === slug);

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20">
        <EmptyState
          title="Remedy not found"
          description="This ritual item does not exist in the catalog preview."
          action={
            <Link to="/shop" className="btn-gold px-6 py-3 inline-flex items-center gap-2">
              <ArrowLeft className="h-4 w-4" /> Back to shop
            </Link>
          }
        />
      </div>
    );
  }

  const wished = isInWishlist(product.id);

  return (
    <div className="max-w-[1120px] mx-auto px-6 py-14 space-y-8">
      <Link to="/shop" className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-[#b0b2b9] hover:text-[#efd18e]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to remedies
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-6 border border-[#dbbc8236] overflow-hidden bg-[#191c24]">
          <img src={product.image} alt={product.name} className="w-full h-full object-cover aspect-square" />
        </div>

        <div className="lg:col-span-6 space-y-5">
          <span className="inline-block border border-[#d3ac6955] px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-[#efd18e]">
            {product.tag}
          </span>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#f0ece4]">{product.name}</h1>
          <p className="text-lg text-[#d7d1c7]">{product.subtitle}</p>
          <div className="flex items-baseline gap-3">
            <span className="font-serif-display text-3xl text-[#efd18e]">{formatInr(product.price)}</span>
            <span className="text-sm text-[#88837a] line-through">{formatInr(product.mrp)}</span>
          </div>
          <p className="text-sm text-[#b0b2b9] leading-relaxed">{product.description}</p>

          <ul className="space-y-2 border-y border-[#dbbc8224] py-4">
            {product.highlights.map((h) => (
              <li key={h} className="flex items-center gap-2.5 text-sm text-[#d7d1c7]">
                <Check className="h-4 w-4 text-[#9fc59b] shrink-0" />
                <span>{h}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => addItem(product)}
              className="btn-gold flex-1 min-w-[200px] py-3.5 px-6 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              Add to your shield <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => toggleWishlist(product)}
              className={`btn-outline-gold px-5 py-3.5 inline-flex items-center gap-2 cursor-pointer ${
                wished ? 'bg-[#d3ac6922] border-[#efd18e]' : ''
              }`}
            >
              <Heart className="h-4 w-4" fill={wished ? 'currentColor' : 'none'} />
              {wished ? 'Saved' : 'Wishlist'}
            </button>
          </div>

          <BackendPendingNotice
            phase="Phase 4 · Catalog & Payments API"
            details="Adding to your bag works locally for preview. Verified server inventory, coupons, and Razorpay checkout will connect when Phase 4 is built."
          />
        </div>
      </div>
    </div>
  );
}
