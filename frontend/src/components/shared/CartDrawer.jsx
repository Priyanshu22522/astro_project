import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link } from 'react-router';
import { useCart } from '../../context/CartContext';
import { formatInr } from '../../utils/format';

export default function CartDrawer() {
  const { items, itemCount, subtotal, isDrawerOpen, closeDrawer, updateQuantity, removeItem } =
    useCart();

  if (!isDrawerOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex justify-end"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeDrawer();
      }}
    >
      <aside
        className="w-full max-w-md h-full bg-[#15171d] border-l border-[#dbbc8240] flex flex-col"
        aria-label="Your shopping bag"
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#dbbc822b]">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#d3ac69]">
              Your ritual essentials
            </p>
            <h2 className="font-serif-display text-2xl text-[#f0ece4] mt-0.5">
              Your shield <span className="text-[#b0b2b9] text-lg">({itemCount})</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close shopping bag"
            className="p-2 text-[#b0b2b9] hover:text-[#efd18e] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4">
            <div className="h-14 w-14 rounded-full border border-[#d3ac6944] flex items-center justify-center text-[#d3ac69]">
              <ShoppingBag className="h-6 w-6" strokeWidth={1.4} />
            </div>
            <p className="text-sm text-[#b0b2b9]">Your shield is waiting for its first ritual.</p>
            <Link to="/shop" onClick={closeDrawer} className="btn-gold px-6 py-3 inline-flex items-center gap-2">
              Explore remedies <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-4 pb-4 border-b border-[#dbbc8224] last:border-b-0"
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-20 h-20 object-cover border border-[#dbbc8230] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-serif-display text-lg text-[#f0ece4] leading-tight">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#b0b2b9] mt-0.5">{item.subtitle}</p>
                    <p className="text-sm text-[#efd18e] mt-1.5">{formatInr(item.price)}</p>
                    <div className="flex items-center justify-between mt-2.5">
                      <div className="inline-flex items-center border border-[#dbbc8236]">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          aria-label={`Decrease ${item.name} quantity`}
                          className="p-1.5 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2.5 text-xs text-[#f0ece4]">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          aria-label={`Increase ${item.name} quantity`}
                          className="p-1.5 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="text-xs text-[#b0b2b9] hover:text-[#efa2a0] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-6 py-5 border-t border-[#dbbc8230] bg-[#111318] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#b0b2b9]">Subtotal</span>
                <strong className="text-lg font-serif-display text-[#efd18e]">
                  {formatInr(subtotal)}
                </strong>
              </div>
              <p className="text-xs text-[#88837a]">
                Server-side pricing, coupons, and Razorpay checkout will activate in Phase 4.
              </p>
              <Link
                to="/checkout"
                onClick={closeDrawer}
                className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2"
              >
                Continue to checkout <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
