import type { Habit, HabitLog, UserPreferences } from '../types/habit';
import { addDays, toISODate } from './habitAnalytics';

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'light',
  notificationsEnabled: true,
  dailySummaryTime: '20:00',
  dashboardWidgets: ['today_habits', 'trend_chart'],
};

export function createDemoSeedData(todayISO: string = toISODate(new Date())): {
  habits: Habit[];
  logs: HabitLog[];
} {
  const nowMs = Date.now();
  const habits: Habit[] = [
    {
      id: 'habit_morning_run',
      ownerId: 'demo',
      title: 'Olahraga Pagi 30 Menit',
      category: 'Kebugaran',
      frequency: 'daily',
      targetDaysPerWeek: 6,
      reminderTime: '06:30',
      reminderEnabled: true,
      accentColor: 'emerald',
      archived: false,
      createdAtMs: nowMs - 90 * 86400000,
      updatedAtMs: nowMs,
    },
    {
      id: 'habit_deep_work',
      ownerId: 'demo',
      title: 'Sesi Fokus Mendalam (90 Menit)',
      category: 'Fokus',
      frequency: 'weekdays',
      targetDaysPerWeek: 5,
      reminderTime: '09:00',
      reminderEnabled: true,
      accentColor: 'sky',
      archived: false,
      createdAtMs: nowMs - 90 * 86400000,
      updatedAtMs: nowMs,
    },
    {
      id: 'habit_reading',
      ownerId: 'demo',
      title: 'Membaca Buku Non-Fiksi 20 Halaman',
      category: 'Pembelajaran',
      frequency: 'daily',
      targetDaysPerWeek: 7,
      reminderTime: '21:00',
      reminderEnabled: true,
      accentColor: 'indigo',
      archived: false,
      createdAtMs: nowMs - 90 * 86400000,
      updatedAtMs: nowMs,
    },
    {
      id: 'habit_hydration',
      ownerId: 'demo',
      title: 'Minum 2.5 Liter Air Putih',
      category: 'Kesehatan',
      frequency: 'daily',
      targetDaysPerWeek: 7,
      reminderTime: '13:00',
      reminderEnabled: true,
      accentColor: 'amber',
      archived: false,
      createdAtMs: nowMs - 90 * 86400000,
      updatedAtMs: nowMs,
    },
    {
      id: 'habit_mindfulness',
      ownerId: 'demo',
      title: 'Jurnal Refleksi & Meditasi Sore',
      category: 'Mindfulness',
      frequency: 'daily',
      targetDaysPerWeek: 5,
      reminderTime: '18:30',
      reminderEnabled: true,
      accentColor: 'rose',
      archived: false,
      createdAtMs: nowMs - 90 * 86400000,
      updatedAtMs: nowMs,
    },
    {
      id: 'habit_inbox_zero',
      ownerId: 'demo',
      title: 'Tinjau Prioritas & Rencana Esok',
      category: 'Produktivitas',
      frequency: 'weekdays',
      targetDaysPerWeek: 5,
      reminderTime: '17:00',
      reminderEnabled: false,
      accentColor: 'emerald',
      archived: false,
      createdAtMs: nowMs - 90 * 86400000,
      updatedAtMs: nowMs,
    },
  ];

  // Deterministic pattern over the past 84 days showing realistic ups & downs
  // Recent 2 weeks trend upward nicely after a slight mid-period dip
  const logs: HabitLog[] = [];
  for (let offset = 83; offset >= 0; offset--) {
    const dateISO = addDays(todayISO, -offset);
    habits.forEach((habit, hIdx) => {
      // Skip weekdays-only habits on weekends
      const dt = new Date(dateISO + 'T00:00:00');
      const day = dt.getDay();
      if (habit.frequency === 'weekdays' && (day === 0 || day === 6)) {
        return;
      }

      // Deterministic wave for realistic up/down trend
      const hash = ((offset * 17 + hIdx * 31) % 100) / 100;
      let threshold = 0.72;
      if (offset > 55) threshold = 0.58; // earlier months lower
      else if (offset > 30 && offset <= 42) threshold = 0.55; // noticeable dip
      else if (offset <= 14) threshold = 0.84; // strong upward momentum recently
      if (offset === 0) {
        // Leave 2 habits uncompleted today so user can interactively check them off
        const doneToday = hIdx < 4;
        if (!doneToday) return;
      } else if (hash > threshold) {
        return;
      }

      logs.push({
        id: `${habit.id}_${dateISO}`,
        ownerId: 'demo',
        habitId: habit.id,
        date: dateISO,
        completed: true,
        createdAtMs: nowMs - offset * 86400000,
        updatedAtMs: nowMs - offset * 86400000,
      });
    });
  }

  return { habits, logs };
}
