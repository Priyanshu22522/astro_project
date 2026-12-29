import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import * as shopApi from '../../api/shop';
import { formatDateTimeIST, formatInr } from '../../utils/format';
import { EmptyState, Spinner, StatusBadge } from '../../components/ui/Primitives';

const STATUS_TONE = {
  paid: 'gold',
  processing: 'gold',
  shipped: 'gold',
  delivered: 'success',
  completed: 'success',
  pending: 'neutral',
  cancelled: 'error',
  expired: 'error',
  refunded: 'neutral',
};

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const ordersQuery = useQuery({
    queryKey: ['orders'],
    queryFn: shopApi.listOrders,
  });

  const orders = ordersQuery.data?.orders || [];

  const handleCancel = async (orderId) => {
    try {
      await shopApi.cancelOrder(orderId);
      toast.success('Order cancelled.');
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    } catch (err) {
      toast.error(err.message || 'Could not cancel order.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-line" /> Order History
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1">My Orders</h1>
      </div>

      {ordersQuery.isLoading ? (
        <Spinner label="Loading your orders…" />
      ) : ordersQuery.isError ? (
        <p className="text-sm text-[#efa2a0]">
          {ordersQuery.error?.message || 'Could not load orders.'}
        </p>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No orders yet"
          description="Explore our ritual essentials to place your first order."
          action={
            <Link to="/shop" className="btn-gold px-6 py-3 inline-flex items-center gap-2">
              Browse remedies <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="border border-[#dbbc8236] bg-[#16181f] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#88837a]">
                    Order #{String(order.id).slice(0, 8)} · {formatDateTimeIST(order.created_at || order.createdAt)}
                  </p>
                  <p className="font-serif-display text-2xl text-[#efd18e] mt-0.5">
                    {formatInr(Number(order.total_paise ?? order.totalPaise ?? 0) / 100)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge tone={STATUS_TONE[order.status] || 'neutral'}>
                    {order.status}
                  </StatusBadge>
                  {order.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleCancel(order.id)}
                      className="text-xs text-[#efa2a0] hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {Array.isArray(order.items) && order.items.length > 0 && (
                <div className="border-t border-[#dbbc8224] pt-2.5 space-y-1 text-xs text-[#b0b2b9]">
                  {order.items.map((item, idx) => (
                    <div key={item.id || idx} className="flex justify-between">
                      <span>
                        {item.title} × {item.quantity}
                      </span>
                      <span>
                        {formatInr(
                          (Number(item.unit_price_paise ?? item.unitPricePaise ?? 0) *
                            item.quantity) /
                            100
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {order.shipping_address && (
                <p className="text-xs text-[#88837a]">
                  Ship to: {order.shipping_address.name}, {order.shipping_address.line1},{' '}
                  {order.shipping_address.city}, {order.shipping_address.state}{' '}
                  {order.shipping_address.pincode}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
