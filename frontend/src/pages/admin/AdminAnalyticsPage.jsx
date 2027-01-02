import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as adminApi from '../../api/admin';
import { formatInr } from '../../utils/format';
import { Spinner } from '../../components/ui/Primitives';

const RANGES = ['daily', 'weekly', 'monthly', 'yearly'];

export default function AdminAnalyticsPage() {
  const [range, setRange] = useState('monthly');

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'analytics', range],
    queryFn: () => adminApi.getAdminAnalytics(range),
  });

  if (isLoading) return <Spinner label="Loading analytics…" />;

  const split = data?.revenueSplit || {};
  const splitItems = [
    { label: 'Subscriptions', value: split.subscriptionPaise ?? 0, color: 'bg-[#efd18e]' },
    { label: '₹20 Questions', value: split.questionPaise ?? 0, color: 'bg-[#9fc59b]' },
    { label: 'Extra Kundlis', value: split.kundliPaise ?? 0, color: 'bg-[#8ea8d8]' },
    { label: 'Remedies Shop', value: split.remediesPaise ?? 0, color: 'bg-[#d3ac69]' },
  ];
  const totalSplit = Math.max(1, splitItems.reduce((sum, i) => sum + i.value, 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#dbbc822b] pb-5">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" /> Reports & Insights
          </p>
          <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">Analytics</h1>
        </div>
        <div className="flex gap-1.5 border border-[#dbbc8236] bg-[#16181f] p-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] cursor-pointer ${
                range === r ? 'bg-[#d3ac69] text-[#15120d] font-medium' : 'text-[#b0b2b9]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Revenue Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="border border-[#dbbc8230] bg-[#151821] p-6 space-y-4">
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Revenue Breakdown</h2>
          <div className="space-y-3.5">
            {splitItems.map((item) => {
              const pct = Math.round((item.value / totalSplit) * 100);
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#f0ece4]">{item.label}</span>
                    <span className="text-[#efd18e]">
                      {formatInr(item.value / 100)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-[#0f1116] overflow-hidden rounded-full">
                    <div className={`h-full ${item.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Consultation Breakdown */}
        <div className="border border-[#dbbc8230] bg-[#151821] p-6 space-y-4">
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Consultation Status</h2>
          {(data?.consultationBreakdown || []).length === 0 ? (
            <p className="text-xs text-[#88837a] py-6">No consultation records yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {data.consultationBreakdown.map((c) => (
                <div key={c.status} className="border border-[#dbbc8224] bg-[#111318] p-4">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#88837a]">{c.status}</p>
                  <p className="font-serif-display text-3xl text-[#efd18e] mt-1">{c.count}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Registration Growth */}
      <div className="border border-[#dbbc8230] bg-[#151821] p-6 space-y-3">
        <h2 className="font-serif-display text-2xl text-[#f0ece4]">Registration Growth</h2>
        {(data?.registrationGrowth || []).length === 0 ? (
          <p className="text-xs text-[#88837a] py-4">No registrations in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-[0.14em] text-[#88837a] border-b border-[#dbbc8224]">
                <tr>
                  <th className="py-2 pr-4">Period</th>
                  <th className="py-2 pr-4">Customers</th>
                  <th className="py-2">Pandits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dbbc8218]">
                {data.registrationGrowth.map((g) => (
                  <tr key={g.period}>
                    <td className="py-2 pr-4 text-[#f0ece4]">{g.period}</td>
                    <td className="py-2 pr-4 text-[#efd18e]">{g.customers}</td>
                    <td className="py-2 text-[#9fc59b]">{g.pandits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Top Customers & Popular Services */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="border border-[#dbbc8230] bg-[#151821] p-6 space-y-3">
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Most Active Customers</h2>
          <div className="divide-y divide-[#dbbc8218] text-xs">
            {(data?.topCustomers || []).map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[#f0ece4] truncate">{c.name || '—'}</p>
                  <p className="text-[#88837a] truncate">{c.email}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[#efd18e]">{c.questions} Q · {c.kundlis} K</p>
                  <p className="text-[#88837a]">{c.token_balance} Tokens</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border border-[#dbbc8230] bg-[#151821] p-6 space-y-3">
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Popular Services</h2>
          <div className="divide-y divide-[#dbbc8218] text-xs">
            {(data?.popularServices || []).map((s) => (
              <div key={s.name} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[#f0ece4]">{s.name}</p>
                  <p className="text-[#88837a] uppercase text-[10px]">{s.kind}</p>
                </div>
                <div className="text-right">
                  <p className="text-[#efd18e]">{formatInr(s.revenue_paise / 100)}</p>
                  <p className="text-[#88837a]">{s.orders} order(s)</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
