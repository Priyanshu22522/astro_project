import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Loader2, MapPin, Shield, Sparkles } from 'lucide-react';
import { searchBirthPlaces } from '../../api/places';
import { useLanguage } from '../../context/LanguageContext';

export default function BirthProfileForm({
  initialValues = null,
  submitLabel = 'Save birth details',
  submitting = false,
  onSubmit,
  compact = false,
  showRememberOption = true,
  heading = null,
  note = 'Your birth details are kept private and secure.',
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(initialValues?.fullName || initialValues?.name || '');
  const [birthDate, setBirthDate] = useState(initialValues?.dob || initialValues?.birthDate || '');
  const [birthTime, setBirthTime] = useState(initialValues?.birthTime || '');
  const [gender, setGender] = useState(initialValues?.gender || '');
  const [unknownTime, setUnknownTime] = useState(
    initialValues ? initialValues.birthTime === null : false
  );
  const [placeQuery, setPlaceQuery] = useState(initialValues?.placeName || '');
  const [selectedPlace, setSelectedPlace] = useState(() => {
    if (!initialValues?.latitude || !initialValues?.longitude) return null;
    return {
      id: initialValues.placeId || initialValues.place?.id || 'saved',
      name: initialValues.place?.name || initialValues.placeName?.split(',')[0] || '',
      admin1: initialValues.admin1 || initialValues.place?.admin1 || null,
      country: initialValues.country || initialValues.place?.country || null,
      latitude: Number(initialValues.latitude),
      longitude: Number(initialValues.longitude),
      timeZone: initialValues.timezone || initialValues.timeZone || 'Asia/Kolkata',
      displayName: initialValues.placeName,
    };
  });
  const [rememberOnDevice, setRememberOnDevice] = useState(
    Boolean(initialValues?.rememberOnDevice)
  );

  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [placeError, setPlaceError] = useState('');
  const [formError, setFormError] = useState('');
  const abortRef = useRef(null);
  const timerRef = useRef(null);
  const placeInputRef = useRef(null);

  useEffect(() => {
    if (!initialValues) return;
    setName(initialValues.fullName || initialValues.name || '');
    setBirthDate(initialValues.dob || initialValues.birthDate || '');
    setBirthTime(initialValues.birthTime || '');
    setUnknownTime(initialValues.birthTime === null);
    setPlaceQuery(initialValues.placeName || '');
    setRememberOnDevice(Boolean(initialValues.rememberOnDevice));
    if (initialValues.latitude && initialValues.longitude) {
      setSelectedPlace({
        id: initialValues.placeId || 'saved',
        name: initialValues.placeName?.split(',')[0] || '',
        admin1: initialValues.admin1 || null,
        country: initialValues.country || null,
        latitude: Number(initialValues.latitude),
        longitude: Number(initialValues.longitude),
        timeZone: initialValues.timezone || initialValues.timeZone || 'Asia/Kolkata',
        displayName: initialValues.placeName,
      });
    }
  }, [initialValues]);

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const handlePlaceChange = (val) => {
    setPlaceQuery(val);
    setSelectedPlace(null);
    setSuggestions([]);
    setPlaceError('');
    window.clearTimeout(timerRef.current);
    abortRef.current?.abort();

    if (val.trim().length < 2) {
      setSearching(false);
      return;
    }

    setSearching(true);
    timerRef.current = window.setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const results = await searchBirthPlaces(val, controller.signal);
        setSuggestions(results);
        if (results.length === 0) {
          setPlaceError('No matching places found. Try adding your state or country.');
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setPlaceError(err.message || 'Could not search birth places right now.');
        }
      } finally {
        setSearching(false);
      }
    }, 320);
  };

  const handleSelectPlace = (place) => {
    setSelectedPlace(place);
    setPlaceQuery(place.displayName);
    setSuggestions([]);
    setPlaceError('');
    setFormError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      setFormError('Please enter a valid date of birth.');
      return;
    }
    if (!unknownTime && !birthTime) {
      setFormError('Enter your birth time or check “I don’t know my birth time”.');
      return;
    }
    if (!selectedPlace) {
      setFormError('Choose a birth place from the search suggestions.');
      placeInputRef.current?.focus();
      return;
    }

    onSubmit({
      name: trimmedName,
      fullName: trimmedName,
      birthDate,
      dob: birthDate,
      birthTime: unknownTime ? null : birthTime,
      gender: gender || null,
      placeName: selectedPlace.displayName || placeQuery.trim(),
      placeId: String(selectedPlace.id),
      admin1: selectedPlace.admin1 || null,
      country: selectedPlace.country || null,
      latitude: selectedPlace.latitude,
      longitude: selectedPlace.longitude,
      timeZone: selectedPlace.timeZone,
      timezone: selectedPlace.timeZone,
      place: {
        id: selectedPlace.id,
        name: selectedPlace.name,
        admin1: selectedPlace.admin1,
        country: selectedPlace.country,
        latitude: selectedPlace.latitude,
        longitude: selectedPlace.longitude,
        timeZone: selectedPlace.timeZone,
      },
      rememberOnDevice,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={
        compact
          ? 'border border-[#dbbc824a] bg-[#131419e6] backdrop-blur-md p-5 sm:p-6 space-y-4 shadow-[0_24px_55px_rgba(0,0,0,0.45)]'
          : 'space-y-4'
      }
      noValidate
    >
      {heading && (
        <div className="flex items-center gap-2 text-[#efd18e] text-xs uppercase tracking-[0.16em]">
          <Sparkles className="h-4 w-4 text-[#d3ac69]" />
          <span>{heading}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="bp-name" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
            {t('bp.fullName')}
          </label>
          <input
            id="bp-name"
            type="text"
            className="input-celestial"
            placeholder={t('bp.fullNamePlaceholder')}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="bp-dob" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
            {t('bp.dob')}
          </label>
          <input
            id="bp-dob"
            type="date"
            className="input-celestial"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            max={new Date().toISOString().slice(0, 10)}
            required
          />
        </div>

        <div>
          <label htmlFor="bp-time" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
            {t('bp.time')}
          </label>
          <input
            id="bp-time"
            type="time"
            className="input-celestial"
            value={unknownTime ? '' : birthTime}
            onChange={(e) => setBirthTime(e.target.value)}
            disabled={unknownTime}
            required={!unknownTime}
          />
        </div>

        <div className="relative">
          <label htmlFor="bp-place" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
            {t('bp.place')}
          </label>
          <input
            ref={placeInputRef}
            id="bp-place"
            type="text"
            className="input-celestial"
            placeholder={t('bp.placePlaceholder')}
            autoComplete="off"
            value={placeQuery}
            onChange={(e) => handlePlaceChange(e.target.value)}
            aria-autocomplete="list"
            aria-expanded={suggestions.length > 0}
            aria-controls="bp-place-options"
            required
          />
          {searching && (
            <Loader2 className="h-4 w-4 animate-spin text-[#d3ac69] absolute right-3 top-[38px]" />
          )}

          {suggestions.length > 0 && (
            <ul
              id="bp-place-options"
              role="listbox"
              aria-label="Matching birth places"
              className="absolute left-0 right-0 top-full mt-1 z-30 border border-[#dbbc8255] bg-[#181b22] max-h-56 overflow-y-auto shadow-2xl"
            >
              {suggestions.map((place) => (
                <li key={`${place.id}-${place.latitude}-${place.longitude}`} role="option" aria-selected={selectedPlace?.id === place.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectPlace(place)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-sm hover:bg-[#d3ac691a] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <MapPin className="h-3.5 w-3.5 text-[#d3ac69] shrink-0" />
                      <span className="truncate">
                        <span className="text-[#f0ece4]">{place.name}</span>
                        {(place.admin1 || place.country) && (
                          <span className="block text-[11px] text-[#88837a] truncate">
                            {[place.admin1, place.country].filter(Boolean).join(', ')}
                          </span>
                        )}
                      </span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#d3ac69] shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
        <div>
          <label htmlFor="bp-gender" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1.5">
            {t('bp.gender')}
          </label>
          <select
            id="bp-gender"
            className="input-celestial"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
          >
            <option value="">{t('bp.genderSelect')}</option>
            <option value="male">{t('bp.genderMale')}</option>
            <option value="female">{t('bp.genderFemale')}</option>
            <option value="other">{t('bp.genderOther')}</option>
            <option value="prefer_not_to_say">{t('bp.genderPreferNot')}</option>
          </select>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[#b0b2b9] cursor-pointer select-none sm:pt-5">
          <input
            type="checkbox"
            checked={unknownTime}
            onChange={(e) => setUnknownTime(e.target.checked)}
            className="mt-0.5 accent-[#d3ac69]"
          />
          <span>{t('bp.unknownTime')}</span>
        </label>
      </div>

      {selectedPlace && (
        <p className="inline-flex items-center gap-1.5 text-xs text-[#9fc59b]">
          <Check className="h-3.5 w-3.5" />
          Selected: {selectedPlace.timeZone} ({selectedPlace.latitude.toFixed(2)}°, {selectedPlace.longitude.toFixed(2)}°)
        </p>
      )}

      {placeError && (
        <p className="text-xs text-[#efa2a0]" role="alert">
          {placeError}
        </p>
      )}

      {showRememberOption && (
        <label className="flex items-center gap-2.5 text-xs text-[#b0b2b9] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberOnDevice}
            onChange={(e) => setRememberOnDevice(e.target.checked)}
            className="accent-[#d3ac69]"
          />
          <span>Remember my chart preferences on this device</span>
        </label>
      )}

      {formError && (
        <p className="border border-[#d97c7655] bg-[#d97c7614] px-3 py-2 text-xs text-[#efa2a0]" role="alert">
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="btn-gold w-full py-3.5 px-5 inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Saving…
          </>
        ) : (
          <>
            {submitLabel} <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      {note && (
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#88837a]">
          <Shield className="h-3.5 w-3.5 text-[#d3ac69]" /> {note}
        </p>
      )}
    </form>
  );
}
