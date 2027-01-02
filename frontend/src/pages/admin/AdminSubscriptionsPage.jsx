import { useQuery } from '@tanstack/react-query';
import * as adminApi from '../../api/admin';
import { formatDateTimeIST, formatInr } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function AdminSubscriptionsPage() {
  const subsQuery = useQuery({
    queryKey: ['admin', 'subscriptions'],
    queryFn: adminApi.listAdminSubscriptions,
  });
  const plansQuery = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: adminApi.listAdminPlans,
  });

  if (subsQuery.isLoading) return <Spinner label="Loading subscriptions…" />;

  const summary = subsQuery.data?.summary || {};
  const subs = subsQuery.data?.subscriptions || [];
  const plans = plansQuery.data?.plans || [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#dbbc822b] pb-5">
        <p className="eyebrow">
          <span className="eyebrow-line" /> Membership Revenue
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">Subscriptions & Plans</h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="border border-[#dbbc8230] bg-[#151821] p-5">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">Active Subscriptions</p>
          <p className="font-serif-display text-3xl text-[#9fc59b] mt-1">{summary.activeCount ?? 0}</p>
        </div>
        <div className="border border-[#dbbc8230] bg-[#151821] p-5">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">Expired Subscriptions</p>
          <p className="font-serif-display text-3xl text-[#b0b2b9] mt-1">{summary.expiredCount ?? 0}</p>
        </div>
        <div className="border border-[#efd18e55] bg-[#d3ac6914] p-5">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#efd18e]">Subscription Revenue</p>
          <p className="font-serif-display text-3xl text-[#efd18e] mt-1">
            {formatInr((summary.totalRevenuePaise ?? 0) / 100)}
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="font-serif-display text-2xl text-[#f0ece4]">Available Plans</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {plans.map((pl) => (
            <div key={pl.id} className="border border-[#dbbc8230] bg-[#151821] p-5 space-y-2">
              <div className="flex justify-between items-start gap-2">
                <h3 className="font-serif-display text-xl text-[#f0ece4]">{pl.name}</h3>
                <StatusBadge tone="gold">{pl.kind}</StatusBadge>
              </div>
              <p className="text-2xl font-serif-display text-[#efd18e]">
                {formatInr(Number(pl.price_paise || 0) / 100)}
              </p>
              <p className="text-xs text-[#88837a]">
                {pl.duration_days ? `${pl.duration_days} days` : `${pl.duration_months} months`}
                {pl.questions_per_day != null ? ` · ${pl.questions_per_day} Q/day` : ''}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif-display text-2xl text-[#f0ece4]">Subscribed Customers</h2>
        <div className="border border-[#dbbc8230] bg-[#151821] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#dbbc8224] bg-[#111318] text-[10px] uppercase tracking-[0.14em] text-[#b0b2b9]">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Starts</th>
                <th className="px-4 py-3">Ends</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbbc8218]">
              {subs.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3">
                    <div className="text-[#f0ece4]">{s.customer_name || '—'}</div>
                    <div className="text-[#88837a]">{s.customer_email || '—'}</div>
                  </td>
                  <td className="px-4 py-3 text-[#efd18e]">{s.plan_name}</td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={s.status === 'active' ? 'success' : 'neutral'}>{s.status}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-[#88837a]">{formatDateTimeIST(s.starts_at)}</td>
                  <td className="px-4 py-3 text-[#88837a]">{formatDateTimeIST(s.ends_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
