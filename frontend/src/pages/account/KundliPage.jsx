import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, Loader2, MessageSquare, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import * as usersApi from '../../api/users';
import * as chatApi from '../../api/chat';
import { formatDateIST } from '../../utils/format';
import { NorthIndianKundliOutline } from '../../components/shared/CelestialCharts';
import { EmptyState, Spinner } from '../../components/ui/Primitives';

export default function KundliPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['me', 'birth-profile'],
    queryFn: usersApi.getBirthProfile,
  });

  if (isLoading) return <Spinner label="Loading your birth profile…" />;

  const birthProfile = data?.birthProfile;

  const handleOpenChat = async () => {
    if (!birthProfile || creating) return;
    setCreating(true);
    try {
      const res = await chatApi.createKundli({
        personName: birthProfile.fullName || 'My Chart',
        dob: birthProfile.dob,
        time: birthProfile.birthTime || null,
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
      toast.error(err.message || 'Could not open chat for this Kundli.');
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
          title="Add your birth details to prepare your Kundli"
          description="Save your date, time, and birthplace in PostgreSQL so your chart is ready the moment the astrology engine connects."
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
            Birth Chart for <em className="italic text-[#efd18e]">{birthProfile.fullName || 'You'}.</em>
          </h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={creating}
            onClick={handleOpenChat}
            className="btn-gold px-5 py-2.5 inline-flex items-center gap-2 cursor-pointer"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
            Ask AI about this chart
          </button>
          <Link to="/account/profile" className="btn-outline-gold px-5 py-2.5 text-center">
            Edit birth details
          </Link>
        </div>
      </div>

      <div className="border border-[#d3ac694d] bg-[#d3ac690f] px-4 py-3.5 text-xs text-[#d8c49f]">
        <strong className="text-[#efd18e]">Sample Chart Mode:</strong> Your real birth coordinates are saved in Neon PostgreSQL. Connect <code className="text-[#efd18e]">ASTRO_API_URL</code> &amp; <code className="text-[#efd18e]">ASTRO_API_KEY</code> in <code className="text-[#efd18e]">backend/.env</code> to replace sample placeholders with real sidereal planetary positions.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6">
          <NorthIndianKundliOutline birthProfile={birthProfile} />
        </div>

        <div className="lg:col-span-6 border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Saved Birth Input (Neon DB)</h2>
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
    </div>
  );
}
