import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Sparkles } from 'lucide-react';
import * as notifApi from '../../api/notifications';
import { useAuth } from '../../context/AuthContext';
import { formatDateTimeIST } from '../../utils/format';

export default function NotificationBell() {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notifApi.listNotifications(25),
    enabled: isAuthenticated,
    refetchInterval: 60000,
  });

  const readMutation = useMutation({
    mutationFn: (id) => notifApi.markNotificationRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const readAllMutation = useMutation({
    mutationFn: () => notifApi.markAllNotificationsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!isAuthenticated) return null;

  const notifications = data?.notifications || [];
  const unread = data?.unreadCount ?? 0;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications (${unread} unread)`}
        className="relative p-2 text-[#e8dfd0] hover:text-[#efd18e] transition-colors cursor-pointer"
      >
        <Bell className="h-5 w-5" strokeWidth={1.6} />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#efd18e] text-[#17130c] text-[9px] font-semibold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 border border-[#dbbc8244] bg-[#151821] shadow-2xl z-50 rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-[#dbbc8224] flex items-center justify-between bg-[#111318]">
            <span className="text-[11px] uppercase tracking-[0.14em] text-[#efd18e] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> Notifications
            </span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => readAllMutation.mutate()}
                className="text-[10px] text-[#b0b2b9] hover:text-[#efd18e] inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#dbbc8218]">
            {notifications.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-[#88837a]">
                You’re all caught up. Updates on payments, consultations, and your account will appear here.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    if (!n.isRead) readMutation.mutate(n.id);
                    if (n.link) setOpen(false);
                  }}
                  className={`px-4 py-3 text-xs space-y-1 transition-colors cursor-pointer ${
                    n.isRead ? 'bg-transparent text-[#b0b2b9]' : 'bg-[#d3ac6910] text-[#f0ece4]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-[#efd18e]">{n.title}</p>
                    {!n.isRead && (
                      <span className="h-2 w-2 rounded-full bg-[#efd18e] shrink-0 mt-1" />
                    )}
                  </div>
                  <p className="leading-relaxed">{n.message}</p>
                  <div className="flex items-center justify-between pt-1 text-[10px] text-[#88837a]">
                    <span>{formatDateTimeIST(n.createdAt)}</span>
                    {n.link && (
                      <Link to={n.link} className="text-[#d3ac69] hover:underline">
                        Open →
                      </Link>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
