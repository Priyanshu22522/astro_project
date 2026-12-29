import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  MapPin,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import * as usersApi from '../../api/users';
import * as shopApi from '../../api/shop';
import { formatInr } from '../../utils/format';
import { EmptyState, Spinner } from '../../components/ui/Primitives';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function CheckoutPage() {
  const { items, subtotal, removeItem, clearCart } = useCart();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addrForm, setAddrForm] = useState({
    name: user?.name || '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    isDefault: true,
  });

  const [couponCode, setCouponCode] = useState('');
  const [useWallet, setUseWallet] = useState(false);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [paying, setPaying] = useState(false);

  const addressesQuery = useQuery({
    queryKey: ['addresses'],
    queryFn: usersApi.listAddresses,
    enabled: isAuthenticated,
  });

  const addresses = addressesQuery.data?.addresses || [];

  useEffect(() => {
    if (!selectedAddressId && addresses.length > 0) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      setSelectedAddressId(def.id);
    }
  }, [addresses, selectedAddressId]);

  useEffect(() => {
    if (isAuthenticated && addressesQuery.isSuccess && addresses.length === 0) {
      setShowAddressForm(true);
    }
  }, [isAuthenticated, addressesQuery.isSuccess, addresses.length]);

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(addrForm.phone.trim())) {
      toast.error('Enter a valid 10-digit Indian mobile number starting with 6–9');
      return;
    }
    setSavingAddress(true);
    try {
      const res = await usersApi.createAddress({
        ...addrForm,
        phone: addrForm.phone.trim(),
        line2: addrForm.line2.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ['addresses'] });
      if (res?.address?.id) {
        setSelectedAddressId(res.address.id);
      }
      setShowAddressForm(false);
      setAddrForm({
        name: user?.name || '',
        phone: '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        pincode: '',
        isDefault: false,
      });
      toast.success('Address saved — ready for payment.');
    } catch (err) {
      toast.error(err.message || 'Could not save address.');
    } finally {
      setSavingAddress(false);
    }
  };

  // Sync local cart items with backend server cart using real product UUIDs
  const syncCartToBackend = async () => {
    const existingCart = await shopApi.getCart();
    for (const ci of existingCart.items || []) {
      await shopApi.removeCartItem(ci.productId);
    }

    const catalogRes = await shopApi.listProducts();
    const catalog = catalogRes?.products || [];

    for (const item of items) {
      let productId = UUID_REGEX.test(String(item.id)) ? item.id : null;
      if (!productId) {
        const match = catalog.find(
          (p) =>
            p.slug === item.slug ||
            p.slug === item.id ||
            p.name.toLowerCase() === String(item.name || '').toLowerCase()
        );
        productId = match?.id || null;
      }
      if (!productId) {
        throw new Error(`Could not match "${item.name}" in the store catalog.`);
      }
      await shopApi.setCartItem(productId, item.quantity);
    }
  };

  const handleGetQuote = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/checkout' } } });
      return;
    }
    setQuoteError('');
    try {
      await syncCartToBackend();
      const q = await shopApi.getCheckoutQuote({
        addressId: selectedAddressId || undefined,
        couponCode: couponCode.trim() || undefined,
        useWallet,
      });
      setQuote(q);
      toast.success('Order total updated.');
    } catch (err) {
      setQuote(null);
      setQuoteError(err.message || 'Could not calculate quote.');
    }
  };

  const handlePayNow = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/checkout' } } });
      return;
    }
    if (!selectedAddressId) {
      setShowAddressForm(true);
      toast.error('Please save or select a delivery address first.');
      return;
    }

    setPaying(true);
    setQuoteError('');
    try {
      await syncCartToBackend();

      const orderRes = await shopApi.createOrder(
        {
          addressId: selectedAddressId,
          couponCode: couponCode.trim() || undefined,
          useWallet,
        },
        makeIdempotencyKey()
      );

      if (orderRes?.paidByWallet) {
        clearCart();
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        toast.success('Order confirmed using wallet balance!');
        navigate('/account/orders');
        return;
      }

      const payment = orderRes?.payment;
      if (!payment?.provider_order_id) {
        throw new Error('Payment order could not be initialized.');
      }

      if (!payment.keyId) {
        throw new Error(
          'Razorpay key is not configured on the backend server yet. Please add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.'
        );
      }

      const loaded = await shopApi.loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay checkout. Please check your internet connection.');
      }

      const selectedAddr = addresses.find((a) => a.id === selectedAddressId);

      const rzp = new window.Razorpay({
        key: payment.keyId,
        amount: payment.amount_paise,
        currency: 'INR',
        name: 'Nakshatra Aura',
        description: 'Vedic Remedies Order',
        order_id: payment.provider_order_id,
        prefill: {
          name: selectedAddr?.name || user?.name || '',
          email: user?.email || '',
          contact: selectedAddr?.phone || user?.phone || '',
        },
        theme: {
          color: '#d3ac69',
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
            toast('Payment cancelled — your order is saved in My Orders.');
          },
        },
        handler: async (response) => {
          try {
            await shopApi.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            clearCart();
            queryClient.invalidateQueries({ queryKey: ['orders'] });
            toast.success('Payment successful! Your order is confirmed.');
            navigate('/account/orders');
          } catch (verifyErr) {
            toast.error(
              verifyErr.message ||
                'Payment verification failed. Please check My Orders or contact support.'
            );
          } finally {
            setPaying(false);
          }
        },
      });

      rzp.on('payment.failed', (resp) => {
        setPaying(false);
        toast.error(resp?.error?.description || 'Payment failed. Please try again.');
      });

      rzp.open();
    } catch (err) {
      setQuoteError(err.message || 'Could not start payment.');
      toast.error(err.message || 'Could not start payment.');
      setPaying(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-[960px] mx-auto px-6 py-14 space-y-6">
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
      </div>
    );
  }

  return (
    <div className="max-w-[1040px] mx-auto px-5 sm:px-8 py-12 space-y-8">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-line" /> Secure Checkout
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
          Complete your <em className="italic text-[#efd18e]">shield.</em>
        </h1>
      </div>

      {!authLoading && !isAuthenticated && (
        <div className="border border-[#efd18e55] bg-[#d3ac6914] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-[#f0ece4]">
            Please sign in to select your delivery address and proceed to Razorpay payment.
          </p>
          <Link
            to="/login"
            state={{ from: { pathname: '/checkout' } }}
            className="btn-gold px-5 py-2.5 shrink-0 inline-flex items-center gap-2"
          >
            Sign in <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Delivery Address */}
        <div className="lg:col-span-7 space-y-5">
          <div className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-display text-2xl text-[#f0ece4] flex items-center gap-2">
                <MapPin className="h-5 w-5 text-[#d3ac69]" /> Delivery Address
              </h2>
              {isAuthenticated && !showAddressForm && (
                <button
                  type="button"
                  onClick={() => setShowAddressForm(true)}
                  className="text-xs text-[#efd18e] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add new
                </button>
              )}
            </div>

            {isAuthenticated && addressesQuery.isLoading ? (
              <Spinner label="Loading saved addresses…" />
            ) : (
              <>
                {addresses.length > 0 && (
                  <div className="space-y-2.5">
                    {addresses.map((addr) => {
                      const active = addr.id === selectedAddressId;
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => setSelectedAddressId(addr.id)}
                          className={`w-full text-left p-4 border transition-colors cursor-pointer ${
                            active
                              ? 'border-[#efd18e99] bg-[#d3ac6918]'
                              : 'border-[#dbbc8228] bg-[#111318] hover:border-[#d3ac6955]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-[#f0ece4]">
                              {addr.name} · {addr.phone}
                            </p>
                            {active && <CheckCircle2 className="h-4 w-4 text-[#efd18e] shrink-0" />}
                          </div>
                          <p className="text-xs text-[#b0b2b9] mt-1">
                            {addr.line1}
                            {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} —{' '}
                            {addr.pincode}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {isAuthenticated && showAddressForm && (
                  <form
                    onSubmit={handleSaveAddress}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#dbbc8224]"
                  >
                    <input
                      type="text"
                      placeholder="Recipient name"
                      className="input-celestial"
                      required
                      value={addrForm.name}
                      onChange={(e) => setAddrForm({ ...addrForm, name: e.target.value })}
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      pattern="[6-9][0-9]{9}"
                      placeholder="10-digit mobile number"
                      className="input-celestial"
                      required
                      value={addrForm.phone}
                      onChange={(e) =>
                        setAddrForm({
                          ...addrForm,
                          phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                        })
                      }
                    />
                    <input
                      type="text"
                      placeholder="Address line 1"
                      className="input-celestial sm:col-span-2"
                      required
                      value={addrForm.line1}
                      onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                    />
                    <input
                      type="text"
                      placeholder="Apartment / landmark (optional)"
                      className="input-celestial sm:col-span-2"
                      value={addrForm.line2}
                      onChange={(e) => setAddrForm({ ...addrForm, line2: e.target.value })}
                    />
                    <input
                      type="text"
                      placeholder="City"
                      className="input-celestial"
                      required
                      value={addrForm.city}
                      onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                    />
                    <input
                      type="text"
                      placeholder="State"
                      className="input-celestial"
                      required
                      value={addrForm.state}
                      onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Pincode"
                      className="input-celestial"
                      required
                      value={addrForm.pincode}
                      onChange={(e) =>
                        setAddrForm({
                          ...addrForm,
                          pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                        })
                      }
                    />
                    <div className="flex items-center gap-2 sm:col-span-2 pt-1">
                      <button
                        type="submit"
                        disabled={savingAddress}
                        className="btn-gold px-5 py-2.5 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                      >
                        {savingAddress && <Loader2 className="h-4 w-4 animate-spin" />}
                        Save address
                      </button>
                      {addresses.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAddressForm(false)}
                          className="btn-outline-gold px-4 py-2.5 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: Order Summary & Razorpay */}
        <div className="lg:col-span-5 border border-[#dbbc8236] bg-[#16181f] p-6 space-y-5">
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Order Summary</h2>

          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 pb-3 border-b border-[#dbbc8224] last:border-b-0"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="w-14 h-14 object-cover border border-[#dbbc8230] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-serif-display text-lg text-[#f0ece4] truncate">{item.name}</p>
                  <p className="text-xs text-[#b0b2b9]">
                    Qty {item.quantity} · {formatInr(item.price)}
                  </p>
                </div>
                <p className="text-sm text-[#efd18e] shrink-0">
                  {formatInr(item.price * item.quantity)}
                </p>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="p-1.5 text-[#88837a] hover:text-[#efa2a0] cursor-pointer"
                  aria-label={`Remove ${item.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {isAuthenticated && (
            <div className="space-y-2.5 pt-2 border-t border-[#dbbc8224]">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Coupon code (optional)"
                  className="input-celestial flex-1 text-xs"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                />
                <button
                  type="button"
                  onClick={handleGetQuote}
                  className="btn-outline-gold px-4 py-2 text-xs shrink-0 cursor-pointer"
                >
                  Apply
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#b0b2b9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useWallet}
                  onChange={(e) => setUseWallet(e.target.checked)}
                />
                Use available wallet credits
              </label>
            </div>
          )}

          {quoteError && (
            <p className="text-xs text-[#efa2a0] border border-[#efa2a044] bg-[#efa2a012] p-3">
              {quoteError}
            </p>
          )}

          <div className="space-y-1.5 text-sm border-t border-[#dbbc8224] pt-3">
            <div className="flex justify-between text-[#b0b2b9]">
              <span>Subtotal</span>
              <span>{formatInr(quote ? quote.subtotalPaise / 100 : subtotal)}</span>
            </div>
            {quote?.couponDiscountPaise > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Coupon discount</span>
                <span>−{formatInr(quote.couponDiscountPaise / 100)}</span>
              </div>
            )}
            {quote?.referralDiscountPaise > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Referral discount</span>
                <span>−{formatInr(quote.referralDiscountPaise / 100)}</span>
              </div>
            )}
            {quote?.walletUsedPaise > 0 && (
              <div className="flex justify-between text-emerald-300">
                <span>Wallet credits</span>
                <span>−{formatInr(quote.walletUsedPaise / 100)}</span>
              </div>
            )}
            {quote && (
              <div className="flex justify-between text-[#b0b2b9]">
                <span>Shipping</span>
                <span>
                  {quote.shippingPaise === 0 ? 'Free' : formatInr(quote.shippingPaise / 100)}
                </span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#dbbc8224]">
              <span className="text-[#f0ece4] font-medium">Total</span>
              <strong className="font-serif-display text-2xl text-[#efd18e]">
                {formatInr(quote ? quote.totalPaise / 100 : subtotal)}
              </strong>
            </div>
          </div>

          <button
            type="button"
            disabled={paying || (isAuthenticated && addressesQuery.isLoading)}
            onClick={handlePayNow}
            className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {paying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Opening Razorpay…
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" /> Proceed to payment
              </>
            )}
          </button>
          <p className="text-[11px] text-center text-[#88837a]">
            Secured by Razorpay · UPI, Cards, Netbanking & Wallets
          </p>
        </div>
      </div>
    </div>
  );
}
