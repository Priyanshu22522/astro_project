import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Loader2,
  Maximize2,
  MessageCircle,
  Minimize2,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import * as chatApi from '../../api/chat';
import * as walletApi from '../../api/wallet';
import { loadRazorpayScript } from '../../api/shop';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { formatDateTimeIST } from '../../utils/format';
import UsageLimitModal from './UsageLimitModal';

export default function FloatingChatbot() {
  const { user, isAuthenticated } = useAuth();
  const { language, t } = useLanguage();
  const queryClient = useQueryClient();

  const [isOpen, setIsOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [hiddenBefore, setHiddenBefore] = useState(null);
  const [limitModal, setLimitModal] = useState({ open: false, message: '' });
  const [buying, setBuying] = useState(false);
  const endRef = useRef(null);

  const kundlisQuery = useQuery({
    queryKey: ['chat', 'kundlis'],
    queryFn: chatApi.listKundlis,
    enabled: isAuthenticated && isOpen,
  });

  const activeKundli = kundlisQuery.data?.kundlis?.[0] || null;

  const historyQuery = useQuery({
    queryKey: ['chat', 'history', activeKundli?.id],
    queryFn: () => chatApi.getChatHistory(activeKundli.id),
    enabled: isAuthenticated && isOpen && Boolean(activeKundli?.id),
  });

  const usageQuery = useQuery({
    queryKey: ['chat', 'usage'],
    queryFn: chatApi.getUsage,
    enabled: isAuthenticated && isOpen,
  });

  const allMessages = historyQuery.data?.messages || [];
  const messages = hiddenBefore
    ? allMessages.filter((m) => new Date(m.createdAt).getTime() > hiddenBefore)
    : allMessages;
  const usage = usageQuery.data;

  useEffect(() => {
    if (isOpen && !minimized) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, sending, isOpen, minimized]);

  const handleSend = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || sending || !activeKundli?.id) return;

    setSending(true);
    try {
      const res = await chatApi.sendChatMessage({
        kundliId: activeKundli.id,
        message: text,
        language,
        clientMessageId: crypto.randomUUID(),
      });
      setInput('');
      queryClient.setQueryData(['chat', 'history', activeKundli.id], (old) => {
        if (!old) return old;
        const next = [...old.messages];
        if (res.userMessage && !next.some((m) => m.id === res.userMessage.id)) next.push(res.userMessage);
        if (res.assistantMessage && !next.some((m) => m.id === res.assistantMessage.id)) next.push(res.assistantMessage);
        return { ...old, messages: next };
      });
      if (res.usage) {
        queryClient.setQueryData(['chat', 'usage'], res.usage);
      }
    } catch (err) {
      if (err.status === 402) {
        setLimitModal({ open: true, message: err.message });
      } else {
        toast.error(err.message || 'Could not send message. Please try again.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleBuyQuestion = async () => {
    if (buying) return;
    setBuying(true);
    try {
      const orderRes = await walletApi.createCreditOrder('question', 1);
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
        description: '1 Extra AI Question (₹20)',
        order_id: payment.provider_order_id,
        prefill: { name: user?.name || '', email: user?.email || '', contact: user?.phone || '' },
        theme: { color: '#d3ac69' },
        modal: { ondismiss: () => setBuying(false) },
        handler: async (resp) => {
          try {
            await walletApi.verifyCreditOrder({
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            setLimitModal({ open: false, message: '' });
            queryClient.invalidateQueries({ queryKey: ['chat', 'usage'] });
            queryClient.invalidateQueries({ queryKey: ['wallet', 'tokens'] });
            toast.success('Payment verified! You can now ask your question.');
          } catch (vErr) {
            toast.error(vErr.message || 'Payment verification failed.');
          } finally {
            setBuying(false);
          }
        },
      });
      rzp.on('payment.failed', (resp) => {
        setBuying(false);
        toast.error(resp?.error?.description || 'Payment failed.');
      });
      rzp.open();
    } catch (err) {
      toast.error(err.message || 'Could not start payment.');
      setBuying(false);
    }
  };

  // Don't float over admin or pandit consoles
  if (user?.role === 'admin' || user?.role === 'staff' || user?.role === 'pandit') {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
        {isOpen && (
          <div
            className={`w-[calc(100vw-2.5rem)] sm:w-[390px] rounded-2xl border border-[#efd18e55] bg-[#14161ef5] backdrop-blur-xl shadow-[0_24px_70px_rgba(0,0,0,0.65)] overflow-hidden transition-all duration-300 ${
              minimized ? 'h-14' : 'h-[530px] max-h-[78vh] flex flex-col'
            }`}
          >
            {/* Header */}
            <div className="h-14 px-4 bg-gradient-to-r from-[#221d33] via-[#1c1b29] to-[#17161e] border-b border-[#dbbc8233] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-full border border-[#efd18e66] bg-[#d3ac6922] flex items-center justify-center text-[#efd18e] shrink-0">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f7f2e8] truncate">
                    {t('chatbot.title', 'Nakshatra AI Guide')}
                  </p>
                  <p className="text-[10px] text-[#9fc59b] truncate">
                    {activeKundli ? `${activeKundli.personName} · Online` : 'Vedic Companion'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && !minimized && (
                  <button
                    type="button"
                    onClick={() => setHiddenBefore(Date.now())}
                    title="Clear view"
                    aria-label="Clear chat view"
                    className="p-1.5 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMinimized((v) => !v)}
                  aria-label={minimized ? 'Expand chat' : 'Minimize chat'}
                  className="p-1.5 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
                >
                  {minimized ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => { setIsOpen(false); setMinimized(false); }}
                  aria-label="Close chat"
                  className="p-1.5 text-[#b0b2b9] hover:text-[#efd18e] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!minimized && (
              <>
                {!isAuthenticated ? (
                  <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-4">
                    <div className="h-14 w-14 rounded-full border border-[#efd18e55] bg-[#d3ac6918] flex items-center justify-center text-[#efd18e]">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <h3 className="font-serif-display text-2xl text-[#f0ece4]">
                      {t('chatbot.welcomeTitle', 'Namaste, Seeker.')}
                    </h3>
                    <p className="text-xs text-[#b0b2b9] leading-relaxed">
                      Sign in to chat with your personalized Vedic AI guide. New accounts receive 1 free Kundli and 2 free questions.
                    </p>
                    <div className="flex gap-2.5 w-full">
                      <Link
                        to="/login"
                        onClick={() => setIsOpen(false)}
                        className="btn-outline-gold flex-1 py-2.5 text-center rounded-md"
                      >
                        {t('nav.signin')}
                      </Link>
                      <Link
                        to="/register"
                        onClick={() => setIsOpen(false)}
                        className="btn-gold flex-1 py-2.5 text-center rounded-md"
                      >
                        {t('nav.register')}
                      </Link>
                    </div>
                  </div>
                ) : !activeKundli ? (
                  <div className="flex-1 p-6 flex flex-col items-center justify-center text-center gap-4">
                    {kundlisQuery.isLoading ? (
                      <Loader2 className="h-6 w-6 animate-spin text-[#efd18e]" />
                    ) : (
                      <>
                        <Sparkles className="h-8 w-8 text-[#efd18e]" />
                        <p className="font-serif-display text-2xl text-[#f0ece4]">
                          Create your Kundli first
                        </p>
                        <p className="text-xs text-[#b0b2b9]">
                          Add your birth details so our AI can give chart-personalized guidance.
                        </p>
                        <Link
                          to="/account/chat"
                          onClick={() => setIsOpen(false)}
                          className="btn-gold px-5 py-2.5 rounded-md"
                        >
                          Open Kundli Studio
                        </Link>
                      </>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3" role="log" aria-live="polite">
                      {messages.length === 0 && (
                        <div className="rounded-xl border border-[#dbbc822b] bg-[#1b1e29] p-3.5 text-xs text-[#d7d1c7] leading-relaxed">
                          <p className="text-[#efd18e] font-medium mb-1">
                            {t('chatbot.welcomeTitle', 'Namaste!')}
                          </p>
                          Ask me anything about your chart, career, relationships, peace of mind, or daily timing.
                        </div>
                      )}

                      {messages.map((m) => (
                        <div
                          key={m.id}
                          className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                              m.role === 'user'
                                ? 'bg-gradient-to-br from-[#d3ac69] to-[#b48b50] text-[#17130c] rounded-br-sm'
                                : 'bg-[#1e212d] border border-[#dbbc8228] text-[#ebe6dc] rounded-bl-sm'
                            }`}
                          >
                            {m.content}
                          </div>
                          <span className="text-[9px] text-[#88837a] mt-1 px-1">
                            {formatDateTimeIST(m.createdAt)}
                          </span>
                        </div>
                      ))}

                      {sending && (
                        <div className="flex items-center gap-2 bg-[#1e212d] border border-[#dbbc8228] rounded-2xl rounded-bl-sm px-3.5 py-2.5 w-fit">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#efd18e] animate-bounce" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[#efd18e] animate-bounce [animation-delay:150ms]" />
                          <span className="h-1.5 w-1.5 rounded-full bg-[#efd18e] animate-bounce [animation-delay:300ms]" />
                        </div>
                      )}
                      <div ref={endRef} />
                    </div>

                    {/* Footer Composer */}
                    <form onSubmit={handleSend} className="p-3 border-t border-[#dbbc8226] bg-[#11131a] space-y-1.5 shrink-0">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={input}
                          onChange={(e) => setInput(e.target.value)}
                          placeholder={t('chatbot.placeholder', 'Ask the stars…')}
                          maxLength={1000}
                          disabled={sending}
                          className="flex-1 rounded-full bg-[#191c25] border border-[#dbbc8236] px-4 py-2 text-xs text-[#f0ece4] placeholder:text-[#88837a] focus:outline-none focus:border-[#efd18e]"
                        />
                        <button
                          type="submit"
                          disabled={sending || !input.trim()}
                          aria-label="Send message"
                          className="h-9 w-9 rounded-full bg-gradient-to-br from-[#efd18e] to-[#b48b50] text-[#17130c] flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
                        >
                          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        </button>
                      </div>
                      <div className="flex items-center justify-between px-1 text-[10px] text-[#88837a]">
                        <span>
                          {usage?.premium
                            ? 'Premium · Unlimited'
                            : `${usage?.questionsLeft ?? 0} free left${usage?.paidQuestionCredits ? ` · +${usage.paidQuestionCredits} paid` : ''}`}
                        </span>
                        <Link
                          to="/account/chat"
                          onClick={() => setIsOpen(false)}
                          className="text-[#d3ac69] hover:underline"
                        >
                          Full studio →
                        </Link>
                      </div>
                    </form>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* Floating Launcher Button */}
        <button
          type="button"
          onClick={() => { setIsOpen((v) => !v); setMinimized(false); }}
          aria-label={isOpen ? 'Close AI Astrology Chatbot' : 'Open AI Astrology Chatbot'}
          className="h-14 w-14 rounded-full bg-gradient-to-br from-[#efd18e] via-[#d3ac69] to-[#a78045] text-[#17130c] shadow-[0_12px_35px_rgba(211,172,105,0.45)] flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
        >
          {isOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        </button>
      </div>

      <UsageLimitModal
        isOpen={limitModal.open}
        type="question"
        message={limitModal.message}
        buying={buying}
        onBuy={handleBuyQuestion}
        onClose={() => setLimitModal({ open: false, message: '' })}
      />
    </>
  );
}
