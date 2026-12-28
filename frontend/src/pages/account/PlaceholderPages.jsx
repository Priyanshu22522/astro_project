import { Link } from 'react-router';
import { ArrowRight, CalendarClock, Heart, Package, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { formatInr } from '../../utils/format';
import { BackendPendingNotice, EmptyState } from '../../components/ui/Primitives';

export function OrdersPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif-display text-4xl text-[#f0ece4]">My Orders</h1>
      <BackendPendingNotice
        phase="Phase 4 · Orders & Payments API"
        details="Order history and delivery tracking will appear here once checkout and Razorpay webhooks are implemented."
      />
      <EmptyState
        icon={Package}
        title="No orders yet"
        description="Explore our ritual essentials to browse the collection."
        action={
          <Link to="/shop" className="btn-gold px-6 py-3 inline-flex items-center gap-2">
            Browse remedies <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />
    </div>
  );
}

export function BookingsPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-serif-display text-4xl text-[#f0ece4]">Bookings & Plans</h1>
      <BackendPendingNotice
        phase="Phase 5 · Subscriptions & Bookings API"
        details="Active subscriptions and scheduled astrologer consultations will appear here once Phase 5 is live."
      />
      <EmptyState
        icon={CalendarClock}
        title="No active plans or bookings"
        description="Preview available memberships and consultation options."
        action={
          <Link to="/plans" className="btn-gold px-6 py-3 inline-flex items-center gap-2">
            View plans <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />
    </div>
  );
}

export function CheckoutPage() {
  const { items, subtotal, removeItem } = useCart();

  return (
    <div className="max-w-[960px] mx-auto px-6 py-14 space-y-8">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-line" /> Checkout Preview
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
          Complete your <em className="italic text-[#efd18e]">shield.</em>
        </h1>
      </div>

      <BackendPendingNotice
        phase="Phase 4 · Checkout Quote & Razorpay API"
        title="Real payments are not active yet"
        details="No money is charged and no fake orders are created. Server-side `/checkout/quote`, `/orders`, and Razorpay `/payments/verify` will connect here in Phase 4."
      />

      {items.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Your bag is empty"
          description="Add a ritual remedy from the shop before continuing to checkout."
          action={
            <Link to="/shop" className="btn-gold px-6 py-3 inline-flex items-center gap-2">
              Explore remedies <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      ) : (
        <div className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-4 pb-4 border-b border-[#dbbc8224] last:border-b-0">
              <img src={item.image} alt={item.name} className="w-16 h-16 object-cover border border-[#dbbc8230]" />
              <div className="flex-1">
                <p className="font-serif-display text-xl text-[#f0ece4]">{item.name}</p>
                <p className="text-xs text-[#b0b2b9]">Qty {item.quantity} · {formatInr(item.price)} each</p>
              </div>
              <p className="text-sm text-[#efd18e]">{formatInr(item.price * item.quantity)}</p>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                className="p-2 text-[#88837a] hover:text-[#efa2a0] cursor-pointer"
                aria-label={`Remove ${item.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <div className="flex items-center justify-between pt-3">
            <span className="text-sm text-[#b0b2b9]">Estimated subtotal</span>
            <strong className="font-serif-display text-2xl text-[#efd18e]">{formatInr(subtotal)}</strong>
          </div>
          <Link to="/account/profile" className="btn-outline-gold w-full py-3 inline-flex items-center justify-center gap-2">
            Save your delivery address now <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </div>
  );
}

export function WishlistPage() {
  const { wishlist, addItem, toggleWishlist } = useCart();

  return (
    <div className="max-w-[1100px] mx-auto px-6 py-14 space-y-6">
      <h1 className="font-serif-display text-4xl text-[#f0ece4]">Your Wishlist</h1>
      {wishlist.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No saved remedies yet"
          description="Tap the heart icon on any remedy to keep it here."
          action={
            <Link to="/shop" className="btn-gold px-6 py-3 inline-flex items-center gap-2">
              Explore shop <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {wishlist.map((product) => (
            <article key={product.id} className="border border-[#dbbc8236] bg-[#16181f] overflow-hidden flex flex-col">
              <img src={product.image} alt={product.name} className="w-full aspect-[4/3] object-cover" />
              <div className="p-5 flex flex-col flex-1 gap-2">
                <h2 className="font-serif-display text-2xl text-[#f0ece4]">{product.name}</h2>
                <p className="text-sm text-[#efd18e]">{formatInr(product.price)}</p>
                <div className="mt-auto flex gap-2 pt-2">
                  <button type="button" onClick={() => addItem(product)} className="btn-gold flex-1 py-2.5 cursor-pointer">
                    Add to bag
                  </button>
                  <button type="button" onClick={() => toggleWishlist(product)} className="btn-outline-gold px-4 py-2.5 cursor-pointer">
                    Remove
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
