import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  Crown,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as chatApi from '../../api/chat';
import * as walletApi from '../../api/wallet';
import { loadRazorpayScript } from '../../api/shop';
import { searchBirthPlaces } from '../../api/places';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatDateIST, formatDateTimeIST } from '../../utils/format';
import { Spinner, StatusBadge } from '../../components/ui/Primitives';
import LanguageSwitcher from '../../components/ui/LanguageSwitcher';
import UsageLimitModal from '../../components/shared/UsageLimitModal';

const STARTER_QUESTIONS = [
  'What themes should I reflect on with my birth details?',
  'How can I build a calmer daily routine?',
  'What questions are most helpful to explore in Vedic astrology?',
];

export default function ChatPage() {
  const { kundliId: paramKundliId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, birthProfile } = useAuth();
  const { language, t } = useLanguage();

  const [showNewForm, setShowNewForm] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [pendingClientMsgId, setPendingClientMsgId] = useState(null);
  const [sending, setSending] = useState(false);
  const [buyingCredit, setBuyingCredit] = useState(false);
  const [chatError, setChatError] = useState('');
  const [limitBanner, setLimitBanner] = useState(null);
  const messagesEndRef = useRef(null);

  // New Kundli form state
  const [personName, setPersonName] = useState('');
  const [dob, setDob] = useState('');
  const [time, setTime] = useState('');
  const [unknownTime, setUnknownTime] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [placeSuggestions, setPlaceSuggestions] = useState([]);
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [creatingKundli, setCreatingKundli] = useState(false);
  const [kundliFormError, setKundliFormError] = useState('');
  const placeTimerRef = useRef(null);
  const placeAbortRef = useRef(null);

  // Usage & Kundlis
  const usageQuery = useQuery({
    queryKey: ['chat', 'usage'],
    queryFn: chatApi.getUsage,
  });

  const kundlisQuery = useQuery({
    queryKey: ['chat', 'kundlis'],
    queryFn: chatApi.listKundlis,
  });

  const kundlis = kundlisQuery.data?.kundlis || [];
  const activeKundliId = paramKundliId || kundlis[0]?.id || null;

  // Redirect cleanly to first Kundli URL if none in route param
  useEffect(() => {
    if (!paramKundliId && kundlis[0]?.id) {
      navigate(`/account/chat/${kundlis[0].id}`, { replace: true });
    }
  }, [paramKundliId, kundlis, navigate]);

  // History for selected Kundli
  const historyQuery = useQuery({
    queryKey: ['chat', 'history', activeKundliId],
    queryFn: () => chatApi.getChatHistory(activeKundliId),
    enabled: Boolean(activeKundliId),
  });

  const activeKundli = historyQuery.data?.kundli || kundlis.find((k) => k.id === activeKundliId) || null;
  const messages = historyQuery.data?.messages || [];
  const usage = usageQuery.data;

  // Scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, sending, activeKundliId]);

  // Pre-fill new Kundli form from saved birthProfile when opened
  const openNewKundliModal = () => {
    setKundliFormError('');
    setLimitBanner(null);
    if (birthProfile) {
      setPersonName(birthProfile.fullName || user?.name || '');
      setDob(birthProfile.dob || '');
      setTime(birthProfile.birthTime || '');
      setUnknownTime(birthProfile.birthTime === null);
      setPlaceQuery(birthProfile.placeName || '');
      setSelectedPlace({
        latitude: birthProfile.latitude,
        longitude: birthProfile.longitude,
        timeZone: birthProfile.timezone,
        displayName: birthProfile.placeName,
      });
    } else {
      setPersonName(user?.name || '');
      setDob('');
      setTime('');
      setUnknownTime(false);
      setPlaceQuery('');
      setSelectedPlace(null);
    }
    setPlaceSuggestions([]);
    setShowNewForm(true);
  };

  useEffect(() => {
    return () => {
      window.clearTimeout(placeTimerRef.current);
      placeAbortRef.current?.abort();
    };
  }, []);

  const handlePlaceSearch = (val) => {
    setPlaceQuery(val);
    setSelectedPlace(null);
    setPlaceSuggestions([]);
    window.clearTimeout(placeTimerRef.current);
    placeAbortRef.current?.abort();

    if (val.trim().length < 2) {
      setSearchingPlace(false);
      return;
    }

    setSearchingPlace(true);
    placeTimerRef.current = window.setTimeout(async () => {
      const controller = new AbortController();
      placeAbortRef.current = controller;
      try {
        const results = await searchBirthPlaces(val, controller.signal);
        setPlaceSuggestions(results);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setPlaceSuggestions([]);
        }
      } finally {
        setSearchingPlace(false);
      }
    }, 300);
  };

  const handleCreateKundli = async (e) => {
    e.preventDefault();
    setKundliFormError('');
    if (!personName.trim()) {
      setKundliFormError('Enter a name for this chart.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setKundliFormError('Enter a valid date of birth (YYYY-MM-DD).');
      return;
    }
    if (!unknownTime && !time) {
      setKundliFormError('Enter birth time or check “I don’t know the exact birth time”.');
      return;
    }
    if (!placeQuery.trim()) {
      setKundliFormError('Enter a place of birth.');
      return;
    }

    setCreatingKundli(true);
    try {
      const res = await chatApi.createKundli({
        personName: personName.trim(),
        dob,
        time: unknownTime ? null : time,
        place: selectedPlace?.displayName || placeQuery.trim(),
        latitude: selectedPlace?.latitude ?? null,
        longitude: selectedPlace?.longitude ?? null,
        timezone: selectedPlace?.timeZone ?? null,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['chat', 'kundlis'] }),
        queryClient.invalidateQueries({ queryKey: ['chat', 'usage'] }),
      ]);
      setShowNewForm(false);
      toast.success(res.reused ? 'Loaded your existing matching Kundli.' : 'Kundli created.');
      navigate(`/account/chat/${res.kundli.id}`);
    } catch (err) {
      if (err.status === 402) {
        setLimitBanner({ type: 'kundli', message: err.message });
        setShowNewForm(false);
      } else {
        setKundliFormError(err.message || 'Could not create Kundli.');
      }
    } finally {
      setCreatingKundli(false);
    }
  };

  const handleSend = async (e, presetText = null) => {
    e?.preventDefault();
    if (!activeKundliId || sending) return;

    const text = (presetText ?? messageInput).trim();
    if (!text) return;
    if (text.length > 1000) {
      setChatError('Keep each question under 1,000 characters.');
      return;
    }

    setChatError('');
    setLimitBanner(null);
    setSending(true);

    // Reuse clientMessageId on retry of the same text to prevent duplicate charges/messages
    const clientMessageId = presetText ? crypto.randomUUID() : pendingClientMsgId || crypto.randomUUID();
    if (!presetText) setPendingClientMsgId(clientMessageId);

    try {
      const res = await chatApi.sendChatMessage({
        kundliId: activeKundliId,
        message: text,
        language,
        clientMessageId,
      });

      setMessageInput('');
      setPendingClientMsgId(null);

      // Update cached history & usage immediately
      queryClient.setQueryData(['chat', 'history', activeKundliId], (old) => {
        if (!old) return old;
        const alreadyHasUser = old.messages.some((m) => m.id === res.userMessage?.id);
        const alreadyHasAssistant = old.messages.some((m) => m.id === res.assistantMessage?.id);
        const nextMessages = [...old.messages];
        if (!alreadyHasUser && res.userMessage) nextMessages.push(res.userMessage);
        if (!alreadyHasAssistant && res.assistantMessage) nextMessages.push(res.assistantMessage);
        return { ...old, messages: nextMessages };
      });
      if (res.usage) {
        queryClient.setQueryData(['chat', 'usage'], res.usage);
      } else {
        queryClient.invalidateQueries({ queryKey: ['chat', 'usage'] });
      }
      queryClient.invalidateQueries({ queryKey: ['chat', 'kundlis'] });
    } catch (err) {
      if (err.status === 402) {
        setLimitBanner({ type: 'question', message: err.message });
      } else {
        setChatError(err.message || 'Could not send your question. Your text has been kept so you can retry.');
      }
      if (presetText) setMessageInput(presetText);
    } finally {
      setSending(false);
    }
  };

  const handleBuyCredit = async (kind) => {
    if (buyingCredit) return;
    setBuyingCredit(true);
    try {
      const orderRes = await walletApi.createCreditOrder(kind, 1);
      const payment = orderRes?.payment;
      if (!payment?.provider_order_id || !payment?.keyId) {
        throw new Error('Payment gateway is not configured on the server.');
      }
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay checkout.');
      }
      const rzp = new window.Razorpay({
        key: payment.keyId,
        amount: payment.amount_paise,
        currency: 'INR',
        name: 'Nakshatra Aura',
        description: kind === 'question' ? '1 Extra AI Question (₹20)' : '1 Extra Kundli (₹49)',
        order_id: payment.provider_order_id,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: { color: '#d3ac69' },
        modal: { ondismiss: () => setBuyingCredit(false) },
        handler: async (resp) => {
          try {
            await walletApi.verifyCreditOrder({
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            setLimitBanner(null);
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ['chat', 'usage'] }),
              queryClient.invalidateQueries({ queryKey: ['wallet', 'tokens'] }),
            ]);
            toast.success(
              kind === 'question'
                ? 'Payment successful! You can now ask your question.'
                : 'Payment successful! You can now generate an extra Kundli.'
            );
          } catch (vErr) {
            toast.error(vErr.message || 'Payment verification failed.');
          } finally {
            setBuyingCredit(false);
          }
        },
      });
      rzp.on('payment.failed', (resp) => {
        setBuyingCredit(false);
        toast.error(resp?.error?.description || 'Payment failed.');
      });
      rzp.open();
    } catch (err) {
      toast.error(err.message || 'Could not start payment.');
      setBuyingCredit(false);
    }
  };

  if (kundlisQuery.isLoading || usageQuery.isLoading) {
    return <Spinner label="Loading your consultation studio…" />;
  }

  return (
    <div className="space-y-5">
      {/* Top Header + Usage Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#dbbc822b] pb-5">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-line" /> Astrology Companion
          </p>
          <h1 className="font-serif-display text-4xl text-[#f0ece4] mt-1.5">
            {t('chat.title1')} <em className="italic text-[#efd18e]">{t('chat.title2')}</em>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <LanguageSwitcher compact />
          {usage?.premium ? (
            <StatusBadge tone="gold">
              <Crown className="h-3 w-3" /> Premium · Unlimited
            </StatusBadge>
          ) : (
            <>
              <StatusBadge tone="neutral">
                {usage?.kundliLeft ?? 0} {usage?.kundliLeft === 1 ? 'Kundli' : 'Kundlis'} left
                {usage?.paidKundliCredits > 0 ? ` (+${usage.paidKundliCredits} paid)` : ''}
              </StatusBadge>
              <StatusBadge tone="gold">
                {usage?.questionsLeft ?? 0} {usage?.questionsLeft === 1 ? 'question' : 'questions'} left
                {usage?.paidQuestionCredits > 0 ? ` (+${usage.paidQuestionCredits} paid)` : ''}
              </StatusBadge>
            </>
          )}
          <button
            type="button"
            onClick={openNewKundliModal}
            className="btn-gold px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> {t('chat.newKundli')}
          </button>
        </div>
      </div>

      {/* 402 Limit Reached Upgrade Banner */}
      {limitBanner && (
        <div className="border border-[#efd18e66] bg-[#d3ac6914] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#efd18e] flex items-center gap-1.5">
              <Crown className="h-3.5 w-3.5" /> Free Limit Reached
            </p>
            <p className="text-sm text-[#f0ece4]">{limitBanner.message}</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={buyingCredit}
              onClick={() => handleBuyCredit(limitBanner.type === 'kundli' ? 'kundli' : 'question')}
              className="btn-gold px-4 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              {buyingCredit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {limitBanner.type === 'kundli' ? t('chat.payPerKundli') : t('chat.payPerQuestion')}
            </button>
            <Link to="/plans" className="btn-outline-gold px-4 py-2.5 text-xs inline-flex items-center gap-1.5">
              {t('chat.upgradePlans')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Main Split Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Kundli List */}
        <div className="lg:col-span-4 border border-[#dbbc8236] bg-[#15171d] p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[11px] uppercase tracking-[0.16em] text-[#d3ac69]">
              Your Kundlis ({kundlis.length})
            </h2>
            <button
              type="button"
              onClick={openNewKundliModal}
              className="text-[11px] text-[#efd18e] hover:underline cursor-pointer"
            >
              + Add
            </button>
          </div>

          {kundlis.length === 0 ? (
            <div className="text-center py-8 px-3 space-y-3">
              <Sparkles className="h-6 w-6 text-[#d3ac69] mx-auto" />
              <p className="text-xs text-[#b0b2b9]">
                Create your first Kundli to start a reflective conversation.
              </p>
              <button
                type="button"
                onClick={openNewKundliModal}
                className="btn-outline-gold px-4 py-2 text-[10px] cursor-pointer"
              >
                Create Kundli
              </button>
            </div>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {kundlis.map((k) => {
                const isSelected = k.id === activeKundliId;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      setChatError('');
                      setLimitBanner(null);
                      navigate(`/account/chat/${k.id}`);
                    }}
                    className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#efd18e80] bg-[#d3ac691a]'
                        : 'border-[#dbbc8224] bg-[#111318] hover:border-[#d3ac6955]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-serif-display text-lg text-[#f0ece4] leading-tight truncate">
                        {k.personName}
                      </p>
                      {k.isSample && (
                        <span className="text-[9px] uppercase tracking-[0.12em] text-[#d3ac69] border border-[#d3ac6944] px-1.5 py-0.5 shrink-0">
                          Sample
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#b0b2b9] truncate mt-1">
                      {formatDateIST(k.dob)} · {k.time || 'Time unknown'}
                    </p>
                    <p className="text-[11px] text-[#88837a] truncate">{k.place}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Chat Panel */}
        <div className="lg:col-span-8 border border-[#dbbc8236] bg-[#15171d] flex flex-col min-h-[540px] max-h-[680px]">
          {!activeKundli ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
              <div className="h-14 w-14 rounded-full border border-[#d3ac6955] bg-[#d3ac6912] flex items-center justify-center text-[#efd18e]">
                <MessageSquare className="h-6 w-6" />
              </div>
              <h2 className="font-serif-display text-3xl text-[#f0ece4]">
                Begin your conversation
              </h2>
              <p className="text-sm text-[#b0b2b9] max-w-md">
                Add a Kundli (name, date, time, and birthplace) to start chatting. Free accounts include 1 free Kundli and 2 free questions.
              </p>
              <button
                type="button"
                onClick={openNewKundliModal}
                className="btn-gold px-6 py-3 inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Create first Kundli
              </button>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="px-5 py-4 border-b border-[#dbbc822b] bg-[#13151b] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif-display text-2xl text-[#f0ece4] truncate">
                      {activeKundli.personName}
                    </h2>
                    {activeKundli.isSample && (
                      <StatusBadge tone="neutral">Sample Rashi</StatusBadge>
                    )}
                  </div>
                  <p className="text-xs text-[#88837a] truncate mt-0.5">
                    {activeKundli.place} · {formatDateIST(activeKundli.dob)}
                    {activeKundli.time ? ` at ${activeKundli.time}` : ' (time unknown)'}
                  </p>
                </div>
                {activeKundli.rashi && (
                  <div className="text-right text-xs">
                    <span className="block text-[#efd18e]">{activeKundli.rashi}</span>
                    <span className="block text-[#88837a]">{activeKundli.nakshatra}</span>
                  </div>
                )}
              </div>

              {/* Disclaimer */}
              <div className="px-5 py-2 border-b border-[#dbbc821c] bg-[#111318] text-[11px] text-[#88837a] flex items-center gap-2">
                <Shield className="h-3.5 w-3.5 text-[#d3ac69] shrink-0" />
                <span>
                  Reflective astrology guidance only — not medical, legal, or financial advice. Messages are retained for 30 days.
                </span>
              </div>

              {/* Message List */}
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4" role="log" aria-live="polite">
                {historyQuery.isLoading ? (
                  <Spinner label="Loading messages…" />
                ) : messages.length === 0 ? (
                  <div className="py-6 text-center space-y-4">
                    <Sparkles className="h-6 w-6 text-[#efd18e] mx-auto" />
                    <p className="font-serif-display text-2xl text-[#f0ece4]">
                      Ask something that matters to you.
                    </p>
                    <div className="flex flex-col gap-2 max-w-md mx-auto">
                      {STARTER_QUESTIONS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={sending || (!usage?.premium && usage?.questionsLeft === 0)}
                          onClick={(e) => handleSend(e, q)}
                          className="border border-[#dbbc8236] bg-[#191c24] hover:border-[#efd18e] px-4 py-2.5 text-left text-xs text-[#d7d1c7] flex items-center justify-between gap-2 disabled:opacity-50 cursor-pointer"
                        >
                          <span>{q}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#d3ac69] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <article
                      key={msg.id}
                      className={`p-4 border text-sm leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'ml-auto max-w-[85%] border-[#d3ac6955] bg-[#d3ac6914] text-[#f0ece4]'
                          : 'mr-auto max-w-[90%] border-[#dbbc822b] bg-[#191c24] text-[#e0dcd2]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-1.5 text-[10px] uppercase tracking-[0.16em]">
                        <span className={msg.role === 'user' ? 'text-[#efd18e]' : 'text-[#d3ac69]'}>
                          {msg.role === 'user' ? 'You' : 'Nakshatra Aura'}
                        </span>
                        <span className="text-[#88837a]">{formatDateTimeIST(msg.createdAt)}</span>
                      </div>
                      <p>{msg.content}</p>
                    </article>
                  ))
                )}

                {sending && (
                  <article className="mr-auto max-w-[80%] p-4 border border-[#dbbc822b] bg-[#191c24] text-xs text-[#b0b2b9] flex items-center gap-2.5">
                    <Loader2 className="h-4 w-4 animate-spin text-[#efd18e]" />
                    <span>Reading your chart…</span>
                  </article>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Error bar */}
              {chatError && (
                <div className="mx-5 mb-2 border border-[#d97c7655] bg-[#d97c7614] px-3.5 py-2 text-xs text-[#efa2a0] flex items-center gap-2" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{chatError}</span>
                </div>
              )}

              {/* Composer */}
              <form onSubmit={handleSend} className="p-4 border-t border-[#dbbc822b] bg-[#13151b] space-y-2">
                <div className="flex gap-2.5 items-end">
                  <label htmlFor="chat-question-input" className="sr-only">
                    Ask a question about your chart
                  </label>
                  <textarea
                    id="chat-question-input"
                    rows={2}
                    maxLength={1000}
                    className="input-celestial flex-1 resize-none"
                    placeholder={
                      !usage?.premium && usage?.questionsLeft === 0
                        ? 'Free question limit reached — upgrade to continue…'
                        : t('chat.placeholder')
                    }
                    value={messageInput}
                    disabled={sending}
                    onChange={(e) => {
                      setMessageInput(e.target.value);
                      setPendingClientMsgId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(e);
                      }
                    }}
                  />
                  <button
                    type="submit"
                    disabled={sending || !messageInput.trim()}
                    aria-label="Send question"
                    className="btn-gold h-[66px] px-5 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#88837a]">
                  <span>
                    {usage?.premium
                      ? 'Unlimited questions active'
                      : `${usage?.questionsLeft ?? 0} of ${usage?.freeLimits?.questions ?? 5} free questions remaining`} · {t('chat.replyLangNote')}
                  </span>
                  <span>{messageInput.length}/1,000</span>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Soft golden/purple Usage Limit Popup */}
      <UsageLimitModal
        isOpen={Boolean(limitBanner)}
        type={limitBanner?.type || 'question'}
        message={limitBanner?.message}
        buying={buyingCredit}
        onBuy={() => handleBuyCredit(limitBanner?.type === 'kundli' ? 'kundli' : 'question')}
        onClose={() => setLimitBanner(null)}
      />

      {/* New Kundli Modal */}
      {showNewForm && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowNewForm(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="relative w-full max-w-lg border border-[#dbbc8252] bg-[#16181f] p-6 sm:p-7 space-y-4 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 p-2 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#d3ac69]">New Birth Chart</p>
              <h2 className="font-serif-display text-3xl text-[#f0ece4] mt-0.5">
                Create a Kundli
              </h2>
            </div>

            {kundliFormError && (
              <p className="border border-[#d97c7655] bg-[#d97c7614] px-3 py-2 text-xs text-[#efa2a0]" role="alert">
                {kundliFormError}
              </p>
            )}

            <form onSubmit={handleCreateKundli} className="space-y-3.5" noValidate>
              <div>
                <label htmlFor="nk-name" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1">
                  Person name
                </label>
                <input
                  id="nk-name"
                  type="text"
                  className="input-celestial"
                  placeholder="Full name"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="nk-dob" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1">
                    Date of birth
                  </label>
                  <input
                    id="nk-dob"
                    type="date"
                    className="input-celestial"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="nk-time" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1">
                    Time of birth (24h)
                  </label>
                  <input
                    id="nk-time"
                    type="time"
                    className="input-celestial"
                    value={unknownTime ? '' : time}
                    disabled={unknownTime}
                    onChange={(e) => setTime(e.target.value)}
                    required={!unknownTime}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#b0b2b9] cursor-pointer">
                <input
                  type="checkbox"
                  checked={unknownTime}
                  onChange={(e) => setUnknownTime(e.target.checked)}
                  className="accent-[#d3ac69]"
                />
                I don’t know the exact birth time
              </label>

              <div className="relative">
                <label htmlFor="nk-place" className="block text-[11px] uppercase tracking-[0.12em] text-[#b0b2b9] mb-1">
                  Place of birth
                </label>
                <input
                  id="nk-place"
                  type="text"
                  className="input-celestial"
                  placeholder="Search city (e.g. Jaipur, Delhi)"
                  autoComplete="off"
                  value={placeQuery}
                  onChange={(e) => handlePlaceSearch(e.target.value)}
                  required
                />
                {searchingPlace && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#d3ac69] absolute right-3 top-[34px]" />
                )}
                {placeSuggestions.length > 0 && (
                  <ul className="absolute left-0 right-0 top-full mt-1 z-30 border border-[#dbbc8255] bg-[#181b22] max-h-48 overflow-y-auto shadow-2xl">
                    {placeSuggestions.map((p) => (
                      <li key={`${p.id}-${p.latitude}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPlace(p);
                            setPlaceQuery(p.displayName);
                            setPlaceSuggestions([]);
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2 text-left text-xs hover:bg-[#d3ac691a] cursor-pointer"
                        >
                          <MapPin className="h-3.5 w-3.5 text-[#d3ac69] shrink-0" />
                          <span className="truncate text-[#f0ece4]">{p.displayName}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <button
                type="submit"
                disabled={creatingKundli}
                className="btn-gold w-full py-3.5 inline-flex items-center justify-center gap-2 cursor-pointer mt-2"
              >
                {creatingKundli && <Loader2 className="h-4 w-4 animate-spin" />}
                {creatingKundli ? 'Creating Kundli…' : 'Create Kundli & start chat'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
