import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, Loader2, MessageSquare, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import * as usersApi from '../../api/users';
import * as chatApi from '../../api/chat';
import { formatDateIST } from '../../utils/format';
import { NorthIndianKundliOutline } from '../../components/shared/CelestialCharts';
import { EmptyState, Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function KundliPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);

  const bpQuery = useQuery({
    queryKey: ['me', 'birth-profile'],
    queryFn: usersApi.getBirthProfile,
  });

  const kundlisQuery = useQuery({
    queryKey: ['chat', 'kundlis'],
    queryFn: chatApi.listKundlis,
  });

  if (bpQuery.isLoading) return <Spinner label="Loading your birth profile…" />;

  const birthProfile = bpQuery.data?.birthProfile;
  const kundlis = kundlisQuery.data?.kundlis || [];
  const latestKundli = kundlis[0] || null;
  const chart = latestKundli?.chart || null;
  const planets = Array.isArray(chart?.planets) ? chart.planets : [];
  const ascendant =
    chart?.ascendant && typeof chart.ascendant === 'object' ? chart.ascendant : null;

  const handleOpenChat = async () => {
    if (!birthProfile || creating) return;
    setCreating(true);
    try {
      const res = await chatApi.createKundli({
        personName: birthProfile.fullName || 'My Chart',
        dob: birthProfile.dob,
        time: birthProfile.birthTime || null,
        gender: birthProfile.gender || null,
        place: birthProfile.placeName,
        latitude: birthProfile.latitude,
        longitude: birthProfile.longitude,
        timezone: birthProfile.timezone,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['chat', 'kundlis'] }),
        queryClient.invalidateQueries({ queryKey: ['chat', 'usage'] }),
      ]);
      navigate(`/account/chat/${res.kundli.id}`);
    } catch (err) {
      if (err.status === 402) {
        toast.error(err.message);
        navigate('/plans');
      } else {
        toast.error(err.message || 'Could not generate Kundli.');
      }
    } finally {
      setCreating(false);
    }
  };

  if (!birthProfile) {
    return (
      <div className="space-y-6">
        <h1 className="font-serif-display text-4xl text-[#f0ece4]">My Kundli</h1>
        <EmptyState
          icon={Sparkles}
          title="Add your birth details to generate your Kundli"
          description="Every new account includes 1 free Vedic Kundli generated with real sidereal calculations."
          action={
            <Link to="/account/profile" className="btn-gold px-6 py-3 inline-flex items-center gap-2">
              Add birth details <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" /> Sidereal Blueprint
          </p>
          <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
            Birth Chart for{' '}
            <em className="italic text-[#efd18e]">{birthProfile.fullName || 'You'}.</em>
          </h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={creating}
            onClick={handleOpenChat}
            className="btn-gold px-5 py-2.5 inline-flex items-center gap-2 cursor-pointer"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <MessageSquare className="h-4 w-4" />
            )}
            {latestKundli ? 'Ask AI about this chart' : 'Generate Kundli & Chat'}
          </button>
          <Link to="/account/profile" className="btn-outline-gold px-5 py-2.5 text-center">
            Edit birth details
          </Link>
        </div>
      </div>

      {latestKundli && !latestKundli.isSample && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="border border-[#dbbc8244] bg-[#16181f] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#88837a]">Lagna (Ascendant)</p>
            <p className="font-serif-display text-2xl text-[#efd18e] mt-1">
              {ascendant?.sign || '—'}
            </p>
            {ascendant?.degree && <p className="text-xs text-[#b0b2b9]">{ascendant.degree}</p>}
          </div>
          <div className="border border-[#dbbc8244] bg-[#16181f] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#88837a]">Moon Sign (Rashi)</p>
            <p className="font-serif-display text-2xl text-[#efd18e] mt-1">
              {latestKundli.rashi || '—'}
            </p>
            {chart?.sunSign && <p className="text-xs text-[#b0b2b9]">Sun Sign: {chart.sunSign}</p>}
          </div>
          <div className="border border-[#dbbc8244] bg-[#16181f] p-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#88837a]">Nakshatra</p>
            <p className="font-serif-display text-2xl text-[#efd18e] mt-1">
              {latestKundli.nakshatra || '—'}
            </p>
            <StatusBadge tone="success">VedAstro Live</StatusBadge>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6">
          <NorthIndianKundliOutline birthProfile={birthProfile} />
        </div>

        <div className="lg:col-span-6 border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Saved Birth Details</h2>
          <dl className="divide-y divide-[#dbbc8220] text-sm">
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#88837a]">Full name</dt>
              <dd className="text-[#f0ece4] text-right">{birthProfile.fullName || '—'}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#88837a]">Date of birth</dt>
              <dd className="text-[#f0ece4] text-right">{formatDateIST(birthProfile.dob)}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#88837a]">Time of birth</dt>
              <dd className="text-[#f0ece4] text-right">
                {birthProfile.birthTime || 'Unknown (houses approximate)'}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#88837a]">Place</dt>
              <dd className="text-[#f0ece4] text-right">{birthProfile.placeName}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#88837a]">Coordinates</dt>
              <dd className="text-[#f0ece4] text-right">
                {birthProfile.latitude.toFixed(4)}°, {birthProfile.longitude.toFixed(4)}°
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#88837a]">Timezone</dt>
              <dd className="text-[#efd18e] text-right">{birthProfile.timezone}</dd>
            </div>
          </dl>
        </div>
      </div>

      {planets.length > 0 && (
        <div className="border border-[#dbbc8236] bg-[#16181f] p-6 overflow-x-auto">
          <h2 className="font-serif-display text-2xl text-[#f0ece4] mb-4">
            Planetary Positions (Sidereal)
          </h2>
          <table className="w-full text-sm text-left min-w-[540px]">
            <thead>
              <tr className="border-b border-[#dbbc8230] text-[10px] uppercase tracking-[0.14em] text-[#d3ac69]">
                <th className="py-2.5 pr-4">Planet</th>
                <th className="py-2.5 pr-4">Sign (Rashi)</th>
                <th className="py-2.5 pr-4">Degree</th>
                <th className="py-2.5 pr-4">Nakshatra</th>
                <th className="py-2.5 pr-4">House</th>
                <th className="py-2.5">Dignity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dbbc821c]">
              {planets.map((p) => (
                <tr key={p.name}>
                  <td className="py-2.5 pr-4 font-medium text-[#f0ece4]">
                    {p.name}
                    {p.retrograde ? ' (R)' : ''}
                  </td>
                  <td className="py-2.5 pr-4 text-[#efd18e]">{p.sign || '—'}</td>
                  <td className="py-2.5 pr-4 text-[#b0b2b9]">{p.degree || '—'}</td>
                  <td className="py-2.5 pr-4 text-[#b0b2b9]">{p.nakshatra || '—'}</td>
                  <td className="py-2.5 pr-4 text-[#b0b2b9]">{p.house || '—'}</td>
                  <td className="py-2.5 text-[#88837a]">{p.dignity || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
