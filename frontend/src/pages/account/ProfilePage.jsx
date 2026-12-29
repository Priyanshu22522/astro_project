import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, MapPin, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import * as usersApi from '../../api/users';
import * as authApi from '../../api/auth';
import BirthProfileForm from '../../components/shared/BirthProfileForm';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';

export default function ProfilePage() {
  const { user, birthProfile, setUser, setBirthProfile, refreshMe } = useAuth();
  const queryClient = useQueryClient();

  // Profile fields
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [rememberDevice, setRememberDevice] = useState(Boolean(user?.rememberDevice));

  // Email verify OTP
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailDevOtp, setEmailDevOtp] = useState('');
  const [emailOtpCode, setEmailOtpCode] = useState('');

  // Change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Address form
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrForm, setAddrForm] = useState({
    name: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
    isDefault: false,
  });

  useEffect(() => {
    setName(user?.name || '');
    setEmail(user?.email || '');
    setPhone(user?.phone || '');
    setRememberDevice(Boolean(user?.rememberDevice));
  }, [user]);

  const addressesQuery = useQuery({
    queryKey: ['me', 'addresses'],
    queryFn: usersApi.listAddresses,
  });

  const updateProfileMutation = useMutation({
    mutationFn: usersApi.updateMe,
    onSuccess: (res) => {
      setUser(res.user);
      queryClient.invalidateQueries({ queryKey: ['me', 'dashboard'] });
      toast.success('Profile updated.');
    },
    onError: (err) => toast.error(err.message || 'Could not update profile.'),
  });

  const saveBirthMutation = useMutation({
    mutationFn: usersApi.saveBirthProfile,
    onSuccess: (res) => {
      setBirthProfile(res.birthProfile);
      queryClient.invalidateQueries({ queryKey: ['me', 'dashboard'] });
      toast.success('Birth details saved to Neon PostgreSQL.');
    },
    onError: (err) => toast.error(err.message || 'Could not save birth details.'),
  });

  const createAddressMutation = useMutation({
    mutationFn: usersApi.createAddress,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'addresses'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'dashboard'] });
      setShowAddrForm(false);
      setAddrForm({
        name: '',
        phone: '',
        line1: '',
        line2: '',
        city: '',
        state: '',
        pincode: '',
        isDefault: false,
      });
      toast.success('Address added.');
    },
    onError: (err) => toast.error(err.message || 'Could not add address.'),
  });

  const setDefaultAddressMutation = useMutation({
    mutationFn: (id) => usersApi.updateAddress(id, { isDefault: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'addresses'] });
      toast.success('Default address updated.');
    },
    onError: (err) => toast.error(err.message || 'Could not update address.'),
  });

  const deleteAddressMutation = useMutation({
    mutationFn: usersApi.deleteAddress,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['me', 'addresses'] });
      queryClient.invalidateQueries({ queryKey: ['me', 'dashboard'] });
      toast.success('Address deleted.');
    },
    onError: (err) => toast.error(err.message || 'Could not delete address.'),
  });

  const handleProfileSave = (e) => {
    e.preventDefault();
    const payload = { rememberDevice };
    if (name.trim()) payload.name = name.trim();
    if (email.trim() && email.trim().toLowerCase() !== String(user?.email || '').toLowerCase()) {
      payload.email = email.trim();
    }
    if (phone.trim() && phone.trim() !== String(user?.phone || '')) {
      payload.phone = phone.trim();
    }
    updateProfileMutation.mutate(payload);
  };

  const handleRequestEmailVerify = async () => {
    try {
      const res = await usersApi.verifyMyEmail({});
      if (res.alreadyVerified || res.verified) {
        await refreshMe();
        toast.success('Email is already verified.');
        return;
      }
      setEmailOtpSent(true);
      setEmailDevOtp(res.devOtp || '');
      toast.success(res.devOtp ? 'Verification OTP generated (dev mode).' : 'Verification OTP sent.');
    } catch (err) {
      toast.error(err.message || 'Could not send verification OTP.');
    }
  };

  const handleConfirmEmailVerify = async (e) => {
    e.preventDefault();
    try {
      const res = await usersApi.verifyMyEmail({ code: emailOtpCode.trim() });
      if (res.user) setUser(res.user);
      setEmailOtpSent(false);
      setEmailOtpCode('');
      setEmailDevOtp('');
      toast.success('Email verified!');
    } catch (err) {
      toast.error(err.message || 'Invalid verification code.');
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    try {
      await authApi.changePassword({
        ...(currentPassword ? { currentPassword } : {}),
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password updated. Other active sessions were signed out.');
    } catch (err) {
      toast.error(err.message || 'Could not change password.');
    }
  };

  const handleAddressSubmit = (e) => {
    e.preventDefault();
    createAddressMutation.mutate(addrForm);
  };

  const addresses = addressesQuery.data?.addresses || [];

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">
          <span className="eyebrow-line" /> Profile & Settings
        </p>
        <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-2">
          Your <em className="italic text-[#efd18e]">details.</em>
        </h1>
      </div>

      {/* Account Profile */}
      <form onSubmit={handleProfileSave} className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Account Profile</h2>
          <div className="flex items-center gap-2">
            {user?.emailVerified && <StatusBadge tone="success">Email Verified</StatusBadge>}
            {user?.phoneVerified && <StatusBadge tone="success">Phone Verified</StatusBadge>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Full name
            </label>
            <input
              id="prof-name"
              type="text"
              className="input-celestial"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Phone
            </label>
            <input
              id="prof-phone"
              type="tel"
              inputMode="tel"
              maxLength={13}
              pattern="(\+91)?[6-9][0-9]{9}"
              className="input-celestial"
              placeholder="+919876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, '').slice(0, 13))}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="prof-email" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Email address
            </label>
            <input
              id="prof-email"
              type="email"
              className="input-celestial"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-[#b0b2b9] cursor-pointer">
          <input
            type="checkbox"
            checked={rememberDevice}
            onChange={(e) => setRememberDevice(e.target.checked)}
            className="accent-[#d3ac69]"
          />
          <span>Remember session preferences on this device</span>
        </label>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={updateProfileMutation.isPending}
            className="btn-gold px-6 py-3 inline-flex items-center gap-2 cursor-pointer"
          >
            {updateProfileMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Save profile
          </button>

          {user?.email && !user?.emailVerified && !emailOtpSent && (
            <button
              type="button"
              onClick={handleRequestEmailVerify}
              className="btn-outline-gold px-5 py-3 inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" /> Verify email
            </button>
          )}
        </div>
      </form>

      {emailOtpSent && (
        <form onSubmit={handleConfirmEmailVerify} className="border border-[#d3ac6955] bg-[#d3ac6910] p-5 space-y-3">
          <p className="text-xs text-[#efd18e]">
            Enter the 6-digit code sent to <strong>{user?.email}</strong>.
            {emailDevOtp && (
              <>
                {' '}Dev OTP: <strong className="underline">{emailDevOtp}</strong>
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-3">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="000000"
              value={emailOtpCode}
              onChange={(e) => setEmailOtpCode(e.target.value)}
              className="input-celestial max-w-[180px] tracking-[0.3em] text-center"
            />
            <button type="submit" className="btn-gold px-5 py-2.5 cursor-pointer">
              Confirm OTP
            </button>
          </div>
        </form>
      )}

      {/* Birth Details */}
      <div className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
        <div>
          <h2 className="font-serif-display text-2xl text-[#f0ece4]">Birth Profile</h2>
          <p className="text-xs text-[#88837a] mt-0.5">
            Synced directly with the `birth_profiles` table in Neon PostgreSQL.
          </p>
        </div>
        <BirthProfileForm
          initialValues={birthProfile}
          submitLabel="Save birth details"
          submitting={saveBirthMutation.isPending}
          onSubmit={(payload) => saveBirthMutation.mutate(payload)}
          note="Exact YYYY-MM-DD dates preserved without timezone shifting."
        />
      </div>

      {/* Saved Addresses */}
      <div className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-serif-display text-2xl text-[#f0ece4] flex items-center gap-2">
              <MapPin className="h-5 w-5 text-[#d3ac69]" /> Saved Addresses
            </h2>
            <p className="text-xs text-[#88837a] mt-0.5">
              Used for remedy deliveries when checkout launches.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddrForm((v) => !v)}
            className="btn-outline-gold px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> {showAddrForm ? 'Cancel' : 'Add address'}
          </button>
        </div>

        {showAddrForm && (
          <form onSubmit={handleAddressSubmit} className="border border-[#dbbc822e] bg-[#12141a] p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  setAddrForm({ ...addrForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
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
                placeholder="Pincode (e.g. 248001)"
                className="input-celestial"
                required
                value={addrForm.pincode}
                onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
              />
              <label className="flex items-center gap-2 text-xs text-[#b0b2b9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={addrForm.isDefault}
                  onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })}
                  className="accent-[#d3ac69]"
                />
                Set as default address
              </label>
            </div>
            <button
              type="submit"
              disabled={createAddressMutation.isPending}
              className="btn-gold px-6 py-2.5 inline-flex items-center gap-2 cursor-pointer"
            >
              {createAddressMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save address
            </button>
          </form>
        )}

        {addressesQuery.isLoading ? (
          <Spinner label="Loading addresses…" />
        ) : addresses.length === 0 ? (
          <p className="text-sm text-[#88837a] py-4">No saved addresses yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {addresses.map((addr) => (
              <div key={addr.id} className="border border-[#dbbc822b] bg-[#13151b] p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-[#f0ece4]">{addr.name}</p>
                    <p className="text-xs text-[#b0b2b9]">{addr.phone}</p>
                  </div>
                  {addr.isDefault && <StatusBadge tone="gold">Default</StatusBadge>}
                </div>
                <p className="text-xs text-[#b0b2b9] leading-relaxed">
                  {addr.line1}
                  {addr.line2 ? `, ${addr.line2}` : ''}
                  <br />
                  {addr.city}, {addr.state} — {addr.pincode}
                </p>
                <div className="flex items-center gap-3 mt-auto pt-2 border-t border-[#dbbc821c]">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      onClick={() => setDefaultAddressMutation.mutate(addr.id)}
                      className="text-[11px] text-[#efd18e] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="h-3 w-3" /> Set default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteAddressMutation.mutate(addr.id)}
                    className="text-[11px] text-[#efa2a0] hover:underline inline-flex items-center gap-1 ml-auto cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Password Update */}
      <form onSubmit={handlePasswordChange} className="border border-[#dbbc8236] bg-[#16181f] p-6 space-y-4">
        <h2 className="font-serif-display text-2xl text-[#f0ece4]">Change or Set Password</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pw-current" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              Current password (blank if OTP-only)
            </label>
            <input
              id="pw-current"
              type="password"
              autoComplete="current-password"
              className="input-celestial"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
              New password
            </label>
            <input
              id="pw-new"
              type="password"
              autoComplete="new-password"
              className="input-celestial"
              placeholder="Min 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
        </div>
        <button type="submit" className="btn-outline-gold px-6 py-3 cursor-pointer">
          Update password
        </button>
      </form>
    </div>
  );
}
