import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  MessageSquare,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import * as adminApi from '../../api/admin';
import { formatInr } from '../../utils/format';
import { Spinner } from '../../components/ui/Primitives';

const RANGES = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

export default function AdminOverviewPage() {
  const [range, setRange] = useState('monthly');

  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview', range],
    queryFn: () => adminApi.getAdminOverview(range),
  });

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'analytics', range],
    queryFn: () => adminApi.getAdminAnalytics(range),
  });

  if (overviewQuery.isLoading) {
    return <Spinner label="Loading platform overview…" />;
  }

  const s = overviewQuery.data?.stats || {};
  const revSeries = analyticsQuery.data?.revenueSeries || [];
  const maxRev = Math.max(1, ...revSeries.map((r) => r.revenuePaise || 0));

  const cards = [
    { label: 'Total Customers', value: s.totalCustomers ?? 0, sub: `+${s.newCustomers ?? 0} this period`, icon: Users, to: '/admin/users' },
    { label: 'Total Pandits', value: s.totalPandits ?? 0, sub: `+${s.newPandits ?? 0} new`, icon: Sparkles, to: '/admin/pandits' },
    { label: 'Approved Pandits', value: s.approvedPandits ?? 0, sub: 'Live in directory', icon: CheckCircle2, tone: 'text-[#9fc59b]', to: '/admin/pandits' },
    { label: 'Pending Pandits', value: s.pendingPandits ?? 0, sub: 'Awaiting review', icon: Clock, tone: 'text-[#efd18e]', to: '/admin/pandits' },
    { label: 'Rejected Pandits', value: s.rejectedPandits ?? 0, sub: 'Declined apps', icon: XCircle, tone: 'text-[#efa2a0]', to: '/admin/pandits' },
    { label: 'Active Subscriptions', value: s.activeSubscriptions ?? 0, sub: 'Live memberships', icon: Crown, to: '/admin/subscriptions' },
    { label: 'Total Revenue', value: formatInr((s.totalRevenuePaise ?? 0) / 100), sub: `${s.successfulPayments ?? 0} verified payments`, icon: CreditCard, tone: 'text-[#efd18e]', to: '/admin/payments' },
    { label: 'Pending Payments', value: s.pendingPayments ?? 0, sub: `${s.failedPayments ?? 0} failed`, icon: Clock, to: '/admin/payments' },
    { label: 'Consultations', value: s.totalConsultations ?? 0, sub: `${s.completedConsultations ?? 0} completed`, icon: MessageSquare, to: '/admin/consultations' },
    { label: 'Questions Asked', value: s.totalQuestionsAsked ?? 0, sub: `${s.rangeQuestionsAsked ?? 0} this period`, icon: MessageSquare },
    { label: 'Kundlis Generated', value: s.totalKundlisGenerated ?? 0, sub: `${s.rangeKundlisGenerated ?? 0} this period`, icon: Sparkles },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#dbbc822b] pb-5">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" /> Platform Command Center
          </p>
          <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">
            Dashboard <em className="italic text-[#efd18e]">Overview</em>
          </h1>
        </div>
        <div className="flex items-center gap-1.5 bg-[#16181f] border border-[#dbbc8236] p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                range === r.id
                  ? 'bg-[#d3ac69] text-[#15120d] font-medium'
                  : 'text-[#b0b2b9] hover:text-[#efd18e]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          const inner = (
            <div className="border border-[#dbbc8230] bg-[#151821] hover:border-[#efd18e66] transition-colors p-5 space-y-2 h-full">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#b0b2b9]">{c.label}</p>
                <Icon className={`h-4 w-4 ${c.tone || 'text-[#d3ac69]'}`} />
              </div>
              <p className={`font-serif-display text-3xl ${c.tone || 'text-[#f0ece4]'}`}>{c.value}</p>
              <p className="text-xs text-[#88837a]">{c.sub}</p>
            </div>
          );
          return c.to ? (
            <Link key={c.label} to={c.to} className="block">
              {inner}
            </Link>
          ) : (
            <div key={c.label}>{inner}</div>
          );
        })}
      </div>

      {/* Revenue Bar Chart */}
      <div className="border border-[#dbbc8230] bg-[#151821] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-display text-2xl text-[#f0ece4]">Revenue Trend</h2>
            <p className="text-xs text-[#88837a]">
              Verified store, subscription, question & Kundli payments ({range})
            </p>
          </div>
          <Link
            to="/admin/analytics"
            className="text-xs uppercase tracking-[0.12em] text-[#efd18e] hover:underline inline-flex items-center gap-1"
          >
            Full analytics <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {revSeries.length === 0 ? (
          <p className="text-xs text-[#88837a] py-8 text-center">
            No captured payments recorded in this period yet.
          </p>
        ) : (
          <div className="h-52 flex items-end gap-2 pt-4 overflow-x-auto pb-2">
            {revSeries.map((pt) => {
              const pct = Math.max(6, Math.round((pt.revenuePaise / maxRev) * 100));
              return (
                <div key={pt.period} className="flex-1 min-w-[36px] flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px] text-[#efd18e] whitespace-nowrap">
                    {formatInr(pt.revenuePaise / 100)}
                  </span>
                  <div
                    className="w-full max-w-[42px] bg-gradient-to-t from-[#a78045] to-[#efd18e] rounded-t-sm transition-all"
                    style={{ height: `${pct}%` }}
                    title={`${pt.period}: ${formatInr(pt.revenuePaise / 100)}`}
                  />
                  <span className="text-[9px] text-[#88837a] whitespace-nowrap">
                    {pt.period.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
