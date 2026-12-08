import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Cloud, LogOut, Plus, RefreshCw } from 'lucide-react';
import { formatRealTimeDateAndClock, getUserGreetingName } from '../utils/greeting';

interface TopBarProps {
  onOpenNewHabit: () => void;
  user: User | null;
  authLoading: boolean;
  syncing: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

function GoogleMarkIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.5-5.4 3.5-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.1 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
      />
      <path
        fill="#34A853"
        d="M3.3 7.4l3.2 2.3C7.4 7.7 9.5 6.2 12 6.2c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.1 14.6 2.2 12 2.2 8.2 2.2 4.9 4.4 3.3 7.4z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.8c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.6 3.2 4.9 5.5 8.8 5.5z"
      />
      <path
        fill="#4285F4"
        d="M21.5 13.2H12v-3h9.4c.1.5.2 1.1.2 1.8 0 .4 0 .8-.1 1.2z"
      />
    </svg>
  );
}

function LiveClockStamp() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { dateLabel, timeLabel } = formatRealTimeDateAndClock(now);

  return (
    <div className="flex items-center gap-x-2 text-xs sm:text-[13px] text-[#6F5E4E] min-w-0">
      <span className="hidden md:inline truncate">{dateLabel}</span>
      <span aria-hidden="true" className="hidden md:inline text-[#C7B6A0] shrink-0">
        ·
      </span>
      <time
        dateTime={now.toISOString()}
        className="font-mono tabular-nums font-medium text-[#2B2118] shrink-0"
      >
        <span className="sm:hidden">{timeLabel.slice(0, 5)}</span>
        <span className="hidden sm:inline">{timeLabel}</span>
      </time>
    </div>
  );
}

export function TopBar({
  onOpenNewHabit,
  user,
  authLoading,
  syncing,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const userName = getUserGreetingName(user);
  const avatarInitial = (userName || 'R').charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-20 ritme-liquid-glass border-x-0 border-t-0 px-4 sm:px-7 lg:px-10 py-3 sm:py-3.5 transition-colors duration-300">
      <div className="max-w-[1160px] mx-auto flex items-center justify-between gap-3 sm:gap-6">
        <div className="min-w-0 flex items-center gap-3 sm:gap-4 flex-1">
          <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#2B2118] pr-3 sm:pr-4 border-r border-[#4A3422]/[0.1] whitespace-nowrap shrink-0">
            Ritme.
          </span>
          <div className="min-w-0 flex-1">
            <LiveClockStamp />
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {user ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="flex items-center gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full border border-[#4A3422]/[0.1] bg-[#FFFBF4]/85 text-xs text-[#2B2118] max-w-[145px] sm:max-w-[220px]">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={userName || 'Akun Google'}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-[#9C4D25] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {avatarInitial}
                  </span>
                )}
                <span className="truncate font-medium">{userName}</span>
                {syncing ? (
                  <RefreshCw
                    aria-label="Menyinkronkan data"
                    className="w-3 h-3 animate-spin text-[#9C4D25] shrink-0"
                  />
                ) : (
                  <Cloud
                    aria-label="Tersinkronisasi dengan cloud"
                    className="w-3 h-3 text-[#2F855A] shrink-0"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={onSignOut}
                disabled={authLoading}
                aria-label="Keluar akun Google"
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold rounded-full border border-[#4A3422]/[0.12] bg-[#FFFBF4]/90 text-[#4A3B2D] hover:text-[#D13B3B] hover:bg-[#FFFBF4] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              aria-label="Masuk dengan akun Google"
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold rounded-full border border-[#4A3422]/[0.14] bg-[#FFFBF4]/95 hover:bg-[#FFFBF4] text-[#2B2118] shadow-xs transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <GoogleMarkIcon />
              <span className="sm:hidden">
                {authLoading ? 'Masuk...' : 'Masuk'}
              </span>
              <span className="hidden sm:inline">
                {authLoading ? 'Menghubungkan...' : 'Masuk Google'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenNewHabit}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold rounded-full bg-[#9C4D25] hover:bg-[#823D1B] text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="sm:hidden">Baru</span>
            <span className="hidden sm:inline">Kebiasaan Baru</span>
          </button>
        </div>
      </div>
    </header>
  );
}
