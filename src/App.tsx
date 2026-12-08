import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  MoonStar,
  Sun,
  Sunset,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HabitFormModal } from './components/HabitFormModal';
import { HabitsManagerView } from './components/HabitsManagerView';
import { LiquidGlassSlider } from './components/LiquidGlassSlider';
import { ReminderBanner } from './components/ReminderBanner';
import { RemindersView } from './components/RemindersView';
import { StreakFire } from './components/StreakFire';
import { TopBar } from './components/TopBar';
import { TrendChartCard, type TrendGranularity } from './components/TrendChartCard';
import { useHabitSync, type HabitDraftInput } from './hooks/useHabitSync';
import type {
  ActiveReminderAlert,
  Habit,
  HabitCategory,
  NavTab,
} from './types/habit';
import { getGreetingParts } from './utils/greeting';
import {
  buildCompletionLookup,
  calculateGlobalActivityStreak,
  formatPercentID,
  getCategoryStats,
  getDailyTrendSeries,
  getDashboardKPIs,
  getDueReminders,
  getHabitPerformanceList,
  getMonthlyTrendSeries,
  getWeeklyTrendSeries,
  toISODate,
} from './utils/habitAnalytics';
import { resolveActiveSectionByScroll } from './utils/liquidGlass';
import { formatStreakDayLabel } from './utils/streakFlame';

function HeroGreeting({ user }: { user: User | null }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const { greeting, userName, subtitle } = getGreetingParts(now, user);

  const TimeIcon =
    greeting === 'Selamat Malam'
      ? MoonStar
      : greeting === 'Selamat Sore'
        ? Sunset
        : Sun;

  const iconTone =
    greeting === 'Selamat Malam'
      ? 'bg-[#2B2118] text-[#F5C16C]'
      : greeting === 'Selamat Sore'
        ? 'bg-[#9C4D25] text-[#FFF3E0]'
        : 'bg-[#D97706] text-[#FFFBF4]';

  return (
    <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 lg:gap-5 pt-1">
      <div
        aria-hidden="true"
        className={`w-11 h-11 sm:w-12 sm:h-12 lg:w-14 lg:h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${iconTone}`}
      >
        <TimeIcon className="w-5 h-5 sm:w-6 sm:h-6 lg:w-7 lg:h-7" />
      </div>

      <div className="min-w-0 space-y-0.5 sm:space-y-1">
        <p className="font-display text-[26px] sm:text-[34px] lg:text-[40px] font-extrabold leading-[1.1] tracking-tight">
          <span className="ritme-hero-gradient">{greeting}</span>
          {userName && (
            <>
              <span className="text-[#8C6E54]">, </span>
              <span className="italic font-bold text-[#9C4D25]">{userName}</span>
            </>
          )}
        </p>
        <p className="text-xs sm:text-sm font-medium text-[#6F5E4E]">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

function HabitTrackerWorkspace() {
  const {
    user,
    authLoading,
    authError,
    suggestNewTabForAuth,
    syncing,
    habits,
    logs,
    preferences,
    signInWithGoogle,
    signOutUser,
    updatePreferences,
    createHabit,
    updateHabit,
    deleteHabit,
    toggleHabitLog,
  } = useHabitSync();

  const [activeSection, setActiveSection] = useState<NavTab>('dashboard');
  const [trendGranularity, setTrendGranularity] =
    useState<TrendGranularity>('daily');
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);

  const [activeAlerts, setActiveAlerts] = useState<ActiveReminderAlert[]>([]);
  const triggeredKeysRef = useRef<Set<string>>(new Set());

  const dashboardSectionRef = useRef<HTMLElement>(null);
  const analyticsSectionRef = useRef<HTMLElement>(null);
  const remindersSectionRef = useRef<HTMLElement>(null);
  const programmaticScrollUntilRef = useRef(0);

  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const todayISO = toISODate(new Date());

  const lookup = useMemo(() => buildCompletionLookup(logs), [logs]);
  const kpis = useMemo(
    () => getDashboardKPIs(habits, lookup, todayISO),
    [habits, lookup, todayISO]
  );
  const globalStreak = useMemo(
    () => calculateGlobalActivityStreak(logs, todayISO),
    [logs, todayISO]
  );
  const dailySeries = useMemo(
    () => getDailyTrendSeries(habits, lookup, todayISO, 14),
    [habits, lookup, todayISO]
  );
  const weeklySeries = useMemo(
    () => getWeeklyTrendSeries(habits, lookup, todayISO, 8),
    [habits, lookup, todayISO]
  );
  const monthlySeries = useMemo(
    () => getMonthlyTrendSeries(habits, lookup, todayISO, 6),
    [habits, lookup, todayISO]
  );
  const performances = useMemo(
    () => getHabitPerformanceList(habits, lookup, todayISO),
    [habits, lookup, todayISO]
  );
  const categoryStats = useMemo(
    () => getCategoryStats(habits, lookup, todayISO),
    [habits, lookup, todayISO]
  );

  // Scroll-spy keeps Liquid Glass Dock synced smoothly while scrolling the unified main page
  useEffect(() => {
    const handleScroll = () => {
      if (performance.now() < programmaticScrollUntilRef.current) return;
      const entries: Array<{ id: NavTab; top: number }> = [];
      if (dashboardSectionRef.current) {
        entries.push({
          id: 'dashboard',
          top: dashboardSectionRef.current.getBoundingClientRect().top,
        });
      }
      if (analyticsSectionRef.current) {
        entries.push({
          id: 'analytics',
          top: analyticsSectionRef.current.getBoundingClientRect().top,
        });
      }
      if (remindersSectionRef.current) {
        entries.push({
          id: 'reminders',
          top: remindersSectionRef.current.getBoundingClientRect().top,
        });
      }
      const next = resolveActiveSectionByScroll(entries, 210);
      if (next) {
        setActiveSection((prev) => (prev === next ? prev : next));
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleJumpToSection = useCallback((tab: NavTab) => {
    setActiveSection(tab);
    programmaticScrollUntilRef.current = performance.now() + 750;
    const target =
      tab === 'dashboard'
        ? dashboardSectionRef.current
        : tab === 'analytics'
          ? analyticsSectionRef.current
          : remindersSectionRef.current;

    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Schedule web reminder check every 20 seconds
  useEffect(() => {
    const check = () => {
      const due = getDueReminders({
        habits,
        lookup,
        now: new Date(),
        notificationsEnabled: preferences.notificationsEnabled,
        dailySummaryTime: preferences.dailySummaryTime,
        triggeredKeys: triggeredKeysRef.current,
      });

      if (due.length > 0) {
        due.forEach((item) => {
          triggeredKeysRef.current.add(item.key);
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(item.title, { body: item.body });
            } catch {
              // Ignore browser restriction in headless/sandboxed iframe
            }
          }
        });
        setActiveAlerts((prev) => [...due, ...prev].slice(0, 4));
      }
    };

    check();
    const timer = window.setInterval(check, 20000);
    return () => window.clearInterval(timer);
  }, [
    habits,
    lookup,
    preferences.dailySummaryTime,
    preferences.notificationsEnabled,
  ]);

  const handleRequestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setNotificationPermission(res);
    } catch {
      // Ignore permission rejection
    }
  }, []);

  const handleTriggerTestReminder = useCallback(() => {
    const firstPending = performances.find(
      (p) => lookup.get(`${p.habit.id}_${todayISO}`) !== true
    )?.habit;

    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const alert: ActiveReminderAlert = {
      key: `test_${Date.now()}`,
      habitId: firstPending?.id,
      time: hhmm,
      title: firstPending
        ? `Pengingat Kebiasaan: ${firstPending.title}`
        : 'Pengingat Harian Ritme',
      body: firstPending
        ? `Jangan lupa selesaikan "${firstPending.title}" hari ini untuk menjaga konsistensi Anda.`
        : 'Semua kebiasaan hari ini sudah selesai. Pertahankan konsistensi Anda!',
    };

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(alert.title, { body: alert.body });
      } catch {
        // Ignore in sandbox
      }
    }
    setActiveAlerts((prev) => [alert, ...prev].slice(0, 4));
  }, [lookup, performances, todayISO]);

  const handleSaveHabit = useCallback(
    async (draft: HabitDraftInput, habitId?: string) => {
      if (habitId) {
        await updateHabit(habitId, draft);
      } else {
        await createHabit(draft);
      }
    },
    [createHabit, updateHabit]
  );

  const handleInlineCreateHabit = useCallback(
    async (
      title: string,
      category: HabitCategory,
      initialCheckedDateISO?: string
    ): Promise<Habit> => {
      return await createHabit({
        title,
        category,
        frequency: 'daily',
        targetDaysPerWeek: 7,
        reminderTime: '',
        reminderEnabled: false,
        accentColor: 'emerald',
        initialCheckedDateISO,
      });
    },
    [createHabit]
  );

  const handleInlineRenameHabit = useCallback(
    async (habitId: string, title: string) => {
      await updateHabit(habitId, { title });
    },
    [updateHabit]
  );

  const openNewHabitModal = () => {
    setEditingHabit(null);
    setHabitModalOpen(true);
  };

  const openEditHabitModal = (habit: Habit) => {
    setEditingHabit(habit);
    setHabitModalOpen(true);
  };

  const streakHeadline = formatStreakDayLabel(globalStreak.streakDays);

  const dockItems = useMemo(
    () => [
      { id: 'dashboard' as const, label: 'Dasbor', icon: LayoutDashboard },
      { id: 'analytics' as const, label: 'Evaluasi', icon: ClipboardList },
      {
        id: 'reminders' as const,
        label: 'Pengingat',
        icon: Bell,
        badgeCount: activeAlerts.length,
      },
    ],
    [activeAlerts.length]
  );

  return (
    <div className="min-h-screen flex flex-col ritme-ambient-backdrop text-[#2B2118]">
      <TopBar
        onOpenNewHabit={openNewHabitModal}
        user={user}
        authLoading={authLoading}
        syncing={syncing}
        onSignIn={signInWithGoogle}
        onSignOut={signOutUser}
      />

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-7 lg:px-10 pt-5 sm:pt-7 pb-28 sm:pb-32 space-y-8 sm:space-y-10">
        {authError && (
          <div
            role="alert"
            className="p-4 rounded-2xl border border-[#D13B3B]/25 bg-[#D13B3B]/10 text-xs sm:text-sm text-[#A32222] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <span>{authError}</span>
            <div className="flex items-center gap-2 shrink-0">
              {suggestNewTabForAuth && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#2B2118] text-[#FAF4EA] text-xs font-semibold hover:bg-[#1E1610] transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka di Tab Baru</span>
                </a>
              )}
              <button
                type="button"
                onClick={signInWithGoogle}
                className="px-3 py-1.5 rounded-full border border-[#A32222]/30 bg-[#FFFBF4]/90 text-xs font-semibold text-[#A32222] hover:bg-[#FFFBF4] transition-colors whitespace-nowrap"
              >
                Coba Lagi
              </button>
            </div>
          </div>
        )}

        {/* 1. DASBOR UTAMA + MY HABITS */}
        <section
          id="section-dashboard"
          ref={dashboardSectionRef}
          aria-label="Dasbor Utama dan Kebiasaan Harian"
          className="scroll-mt-24 space-y-5 sm:space-y-6 ritme-view-enter motion-reduce:animate-none"
        >
          {/* Striking Hero Greeting + Flame + 3 KPI Strip (Same vertical order on mobile & desktop) */}
          <div className="space-y-4 sm:space-y-5">
            <HeroGreeting user={user} />

            <div className="py-1 px-1 flex items-center gap-3.5 sm:gap-4">
              <StreakFire days={globalStreak.streakDays} showLabel={false} />
              <div className="min-w-0">
                <div className="font-display text-2xl sm:text-[28px] lg:text-[32px] leading-tight font-bold tracking-tight text-[#2B2118] tabular-nums transition-all duration-500">
                  {streakHeadline}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4 lg:gap-5">
              <div className="ritme-liquid-glass-subtle rounded-[22px] p-4 sm:p-5 lg:p-6 flex flex-col justify-between transition-colors duration-300">
                <div className="text-xs sm:text-[13px] font-medium text-[#6F5E4E]">
                  Selesai Hari Ini
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#2B2118]">
                    {kpis.todayCompleted}/{kpis.todayTotal}
                  </span>
                  <span className="text-xs sm:text-[13px] font-mono tabular-nums text-[#9C4D25] font-semibold">
                    {formatPercentID(kpis.todayRate)}
                  </span>
                </div>
              </div>

              <div className="ritme-liquid-glass-subtle rounded-[22px] p-4 sm:p-5 lg:p-6 flex flex-col justify-between transition-colors duration-300">
                <div className="text-xs sm:text-[13px] font-medium text-[#6F5E4E]">
                  Pencapaian Mingguan
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#2B2118]">
                    {formatPercentID(kpis.weeklyRate)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-mono tabular-nums font-semibold ${
                      kpis.weeklyDelta >= 0 ? 'text-[#2F855A]' : 'text-[#D13B3B]'
                    }`}
                  >
                    {kpis.weeklyDelta >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {kpis.weeklyDelta >= 0
                        ? `Naik ${formatPercentID(kpis.weeklyDelta, true)}`
                        : `Turun ${formatPercentID(kpis.weeklyDelta)}`}
                    </span>
                  </span>
                </div>
              </div>

              <div className="ritme-liquid-glass-subtle rounded-[22px] p-4 sm:p-5 lg:p-6 flex flex-col justify-between transition-colors duration-300">
                <div className="text-xs sm:text-[13px] font-medium text-[#6F5E4E]">
                  Pencapaian Bulanan
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl sm:text-[26px] font-bold font-mono tabular-nums text-[#2B2118]">
                    {formatPercentID(kpis.monthlyRate)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-mono tabular-nums font-semibold ${
                      kpis.monthlyDelta >= 0 ? 'text-[#2F855A]' : 'text-[#D13B3B]'
                    }`}
                  >
                    {kpis.monthlyDelta >= 0 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {kpis.monthlyDelta >= 0
                        ? `Naik ${formatPercentID(kpis.monthlyDelta, true)}`
                        : `Turun ${formatPercentID(kpis.monthlyDelta)}`}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>

            {/* Expressive Zero-Lag Productivity Trend Chart above Habits */}
            <TrendChartCard
              dailySeries={dailySeries}
              weeklySeries={weeklySeries}
              monthlySeries={monthlySeries}
              granularity={trendGranularity}
              onChangeGranularity={setTrendGranularity}
            />

            {/* Enlarged My Habits matrix + Analytics & Weekday breakdown below */}
            <HabitsManagerView
              performances={performances}
              lookup={lookup}
              todayISO={todayISO}
              onToggleHabit={(id, date) => toggleHabitLog(id, date)}
              onInlineCreateHabit={handleInlineCreateHabit}
              onInlineRenameHabit={handleInlineRenameHabit}
              onEditHabit={openEditHabitModal}
              onDeleteHabit={deleteHabit}
            />
          </section>

          {/* 2. EVALUASI & RIWAYAT (Unified on Main Page) */}
          <section
            id="section-analytics"
            ref={analyticsSectionRef}
            aria-label="Evaluasi Performa dan Riwayat"
            className="scroll-mt-24 pt-6 border-t border-[#4A3422]/[0.08] space-y-5"
          >
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#2B2118]">
                Evaluasi &amp; Riwayat
              </h2>
              <p className="text-xs text-[#6F5E4E]">
                Ringkasan konsistensi jangka panjang dan catatan aktivitas harian
              </p>
            </div>

            <AnalyticsView
              habits={habits}
              logs={logs}
              performances={performances}
              categoryStats={categoryStats}
              globalStreak={globalStreak}
            />
          </section>

          {/* 3. PENGINGAT HARIAN WEB (Unified on Main Page) */}
          <section
            id="section-reminders"
            ref={remindersSectionRef}
            aria-label="Pengingat Harian Web"
            className="scroll-mt-24 pt-6 border-t border-[#4A3422]/[0.08] space-y-5"
          >
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#2B2118]">
                Pengingat Harian
              </h2>
              <p className="text-xs text-[#6F5E4E]">
                Jadwal pengingat web real-time untuk menjaga ritme kebiasaan setiap hari
              </p>
            </div>

          <RemindersView
            habits={habits}
            preferences={preferences}
            notificationPermission={notificationPermission}
            onRequestPermission={handleRequestPermission}
            onUpdatePreferences={updatePreferences}
            onUpdateHabit={updateHabit}
            onTriggerTestReminder={handleTriggerTestReminder}
          />
        </section>
      </main>

      {/* Centered Floating Liquid Glass Dock across all screen sizes */}
      <div className="fixed bottom-4 sm:bottom-5 inset-x-0 z-30 flex justify-center px-4 pointer-events-none">
        <div className="pointer-events-auto max-w-full">
          <LiquidGlassSlider
            variant="dock"
            ariaLabel="Navigasi geser cepat Liquid Glass"
            value={activeSection}
            onChange={handleJumpToSection}
            items={dockItems}
          />
        </div>
      </div>

      <HabitFormModal
        isOpen={habitModalOpen}
        editingHabit={editingHabit}
        onSave={handleSaveHabit}
        onDelete={deleteHabit}
        onClose={() => setHabitModalOpen(false)}
      />

      <ReminderBanner
        alerts={activeAlerts}
        onDismiss={(key) =>
          setActiveAlerts((prev) => prev.filter((a) => a.key !== key))
        }
        onCompleteHabit={(habitId, key) => {
          toggleHabitLog(habitId, todayISO, true);
          setActiveAlerts((prev) => prev.filter((a) => a.key !== key));
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HabitTrackerWorkspace />
    </ErrorBoundary>
  );
}
