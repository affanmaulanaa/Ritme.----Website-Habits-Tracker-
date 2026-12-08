import type {
  CategoryStat,
  DashboardKPIs,
  Habit,
  HabitCategory,
  HabitLog,
  HabitPerformance,
  HeatmapCell,
  TrendPoint,
  WeekdayStat,
} from '../types/habit';
import { HABIT_CATEGORIES } from '../types/habit';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function formatPercentID(value: number, withSign = false): string {
  const rounded = round1(value);
  const absFormatted = Math.abs(rounded).toFixed(1).replace('.', ',');
  if (!withSign) {
    return `${rounded < 0 ? '-' : ''}${absFormatted}%`;
  }
  if (rounded > 0) return `+${absFormatted}%`;
  if (rounded < 0) return `-${absFormatted}%`;
  return `${absFormatted}%`;
}

export function formatDecimalID(value: number): string {
  return round1(value).toFixed(1).replace('.', ',');
}

export const CATEGORY_WEIGHT_MAP: Record<HabitCategory, number> = {
  Kesehatan: 2.5,
  Kebugaran: 3.0,
  Fokus: 1.5,
  Produktivitas: 1.5,
  Pembelajaran: 1.5,
  Mindfulness: 1.5,
};

export function getHabitWeight(
  habit: Pick<Habit, 'title' | 'category' | 'weight'>
): number {
  if (typeof habit.weight === 'number' && habit.weight > 0) {
    return round1(habit.weight);
  }
  const title = (habit.title || '').toLowerCase();
  if (/(sholat|salat|shalat)\s*berjamaah|berjamaah/.test(title)) {
    return 4.0;
  }
  if (/\bgym\b|fitness|angkat\s*beban/.test(title)) {
    return 3.5;
  }
  if (/minum\s*air|air\s*putih|\b5\s*(liter|l)\b/.test(title)) {
    return 3.0;
  }
  if (/\blari\b|jogging/.test(title)) {
    return 3.0;
  }
  if (/makan\s*sehat|pola\s*makan/.test(title)) {
    return 2.5;
  }
  if (/bangun\s*(tidur\s*)?(jam\s*)?(0?4([.:]00)?|empat|subuh)/.test(title)) {
    return 2.0;
  }
  if (/futsal|sepak\s*bola|sepakbola/.test(title)) {
    return 2.0;
  }
  if (/\bbasket\b/.test(title)) {
    return 2.0;
  }
  return 1.5;
}

export function inferHabitCategoryFromTitle(title: string): HabitCategory {
  const lower = title.toLowerCase();
  if (/(minum|air|tidur|makan|sayur|buah|vitamin|obat|gigi|kesehatan|sehat|bangun)/.test(lower)) {
    return 'Kesehatan';
  }
  if (/(lari|jogging|gym|olahraga|futsal|sepak\s*bola|basket|push|plank|workout|renang|sepeda|kebugaran)/.test(lower)) {
    return 'Kebugaran';
  }
  if (/(baca|buku|belajar|kursus|bahasa|latihan|pelajaran|riset|tulis|menulis)/.test(lower)) {
    return 'Pembelajaran';
  }
  if (/(meditasi|napas|jurnal|syukur|doa|ibadah|sholat|salat|shalat|mindful|tenang)/.test(lower)) {
    return 'Mindfulness';
  }
  if (/(kerja|tugas|proyek|coding|email|rencana|jadwal|rapikan|bersih)/.test(lower)) {
    return 'Produktivitas';
  }
  return 'Fokus';
}

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(iso: string, offset: number): string {
  const dt = parseISODate(iso);
  dt.setDate(dt.getDate() + offset);
  return toISODate(dt);
}

export function getStartOfWeekISO(iso: string): string {
  const dt = parseISODate(iso);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return toISODate(dt);
}

export function getDaysRange(startISO: string, count: number): string[] {
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(addDays(startISO, i));
  }
  return result;
}

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const FULL_DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function getDayShortNameID(iso: string): string {
  return SHORT_DAYS_ID[parseISODate(iso).getDay()];
}

export function formatShortDateID(iso: string): string {
  const dt = parseISODate(iso);
  return `${dt.getDate()} ${SHORT_MONTHS_ID[dt.getMonth()]}`;
}

export function formatMonthLabelID(year: number, monthIndex: number): string {
  return `${SHORT_MONTHS_ID[monthIndex]} ${String(year).slice(-2)}`;
}

export function isHabitScheduledOnDate(habit: Habit, iso: string): boolean {
  if (habit.archived) return false;
  if (habit.createdAtMs) {
    const createdISO = toISODate(new Date(habit.createdAtMs));
    if (iso < createdISO) return false;
  }
  if (habit.frequency === 'weekdays') {
    const day = parseISODate(iso).getDay();
    return day >= 1 && day <= 5;
  }
  return true;
}

export function buildCompletionLookup(logs: HabitLog[]): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const log of logs) {
    if (log.completed) {
      map.set(`${log.habitId}_${log.date}`, true);
    }
  }
  return map;
}

export function isCompletedOnDate(
  lookup: Map<string, boolean>,
  habitId: string,
  iso: string
): boolean {
  return lookup.get(`${habitId}_${iso}`) === true;
}

export function calculateHabitStreaks(
  habit: Habit,
  lookup: Map<string, boolean>,
  todayISO: string,
  lookbackDays = 1200
): { currentStreak: number; bestStreak: number } {
  let currentStreak = 0;
  let countingCurrent = true;

  const todayDone = isCompletedOnDate(lookup, habit.id, todayISO);
  if (todayDone) {
    currentStreak = 1;
  }

  for (let offset = 1; offset <= lookbackDays; offset++) {
    const dateISO = addDays(todayISO, -offset);
    const done = isCompletedOnDate(lookup, habit.id, dateISO);
    if (!done && !isHabitScheduledOnDate(habit, dateISO)) {
      continue;
    }
    if (done) {
      if (countingCurrent) {
        currentStreak += 1;
      }
    } else {
      countingCurrent = false;
      break;
    }
  }

  let bestStreak = 0;
  let running = 0;
  const startISO = addDays(todayISO, -lookbackDays);
  for (let i = 0; i <= lookbackDays; i++) {
    const dateISO = addDays(startISO, i);
    const done = isCompletedOnDate(lookup, habit.id, dateISO);
    if (!done && !isHabitScheduledOnDate(habit, dateISO)) {
      continue;
    }
    if (done) {
      running += 1;
      if (running > bestStreak) {
        bestStreak = running;
      }
    } else {
      running = 0;
    }
  }

  return { currentStreak, bestStreak };
}

export interface GlobalStreakSummary {
  streakDays: number;
  bestStreakDays: number;
  todayCompletedCount: number;
  completedToday: boolean;
  nextTargetDays: number;
}

export function calculateGlobalActivityStreak(
  logs: HabitLog[],
  todayISO: string,
  lookbackDays = 1200
): GlobalStreakSummary {
  const countsByDate = new Map<string, number>();
  for (const log of logs) {
    if (!log.completed) continue;
    countsByDate.set(log.date, (countsByDate.get(log.date) ?? 0) + 1);
  }

  const todayCompletedCount = countsByDate.get(todayISO) ?? 0;
  const completedToday = todayCompletedCount >= 1;

  let streakDays = 0;
  if (completedToday) {
    streakDays = 1;
    for (let offset = 1; offset <= lookbackDays; offset++) {
      const dateISO = addDays(todayISO, -offset);
      if ((countsByDate.get(dateISO) ?? 0) >= 1) {
        streakDays += 1;
      } else {
        break;
      }
    }
  } else {
    for (let offset = 1; offset <= lookbackDays; offset++) {
      const dateISO = addDays(todayISO, -offset);
      if ((countsByDate.get(dateISO) ?? 0) >= 1) {
        streakDays += 1;
      } else {
        break;
      }
    }
  }

  let bestStreakDays = 0;
  let running = 0;
  const startISO = addDays(todayISO, -lookbackDays);
  for (let i = 0; i <= lookbackDays; i++) {
    const dateISO = addDays(startISO, i);
    if ((countsByDate.get(dateISO) ?? 0) >= 1) {
      running += 1;
      if (running > bestStreakDays) {
        bestStreakDays = running;
      }
    } else {
      running = 0;
    }
  }

  return {
    streakDays,
    bestStreakDays,
    todayCompletedCount,
    completedToday,
    nextTargetDays: streakDays + 1,
  };
}

/**
 * Computes weighted completion statistics with 1-decimal precision.
 * Habits with larger weights (e.g. Kesehatan 3.0, Kebugaran 2.5, Fokus 2.3)
 * contribute proportionally more to the percentage.
 */
export function getWindowCompletionStats(
  habits: Habit[],
  lookup: Map<string, boolean>,
  dates: string[]
): { completed: number; target: number; rate: number } {
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length === 0 || dates.length === 0) {
    return { completed: 0, target: 0, rate: 0 };
  }

  let completed = 0;
  let target = 0;
  let weightedCompleted = 0;
  let weightedTarget = 0;

  for (const dateISO of dates) {
    for (const habit of activeHabits) {
      const done = isCompletedOnDate(lookup, habit.id, dateISO);
      if (!done && !isHabitScheduledOnDate(habit, dateISO)) continue;
      const w = getHabitWeight(habit);
      target += 1;
      weightedTarget += w;
      if (done) {
        completed += 1;
        weightedCompleted += w;
      }
    }
  }

  const rate = weightedTarget === 0 ? 0 : round1((weightedCompleted / weightedTarget) * 100);
  return { completed, target, rate };
}

export function getDailyTrendSeries(
  habits: Habit[],
  lookup: Map<string, boolean>,
  todayISO: string,
  daysCount = 14
): TrendPoint[] {
  const startISO = addDays(todayISO, -(daysCount - 1));
  const dates = getDaysRange(startISO, daysCount);
  const points: TrendPoint[] = [];

  for (let i = 0; i < dates.length; i++) {
    const dateISO = dates[i];
    const stats = getWindowCompletionStats(habits, lookup, [dateISO]);
    const prevRate = i > 0 ? points[i - 1].rate : stats.rate;
    points.push({
      key: dateISO,
      label: `${getDayShortNameID(dateISO)} ${parseISODate(dateISO).getDate()}`,
      sublabel: formatShortDateID(dateISO),
      rate: stats.rate,
      completed: stats.completed,
      target: stats.target,
      delta: i === 0 ? 0 : round1(stats.rate - prevRate),
    });
  }

  return points;
}

export function getWeeklyTrendSeries(
  habits: Habit[],
  lookup: Map<string, boolean>,
  todayISO: string,
  weeksCount = 8
): TrendPoint[] {
  const currentWeekStart = getStartOfWeekISO(todayISO);
  const points: TrendPoint[] = [];

  for (let w = weeksCount - 1; w >= 0; w--) {
    const weekStart = addDays(currentWeekStart, -w * 7);
    const weekEnd = addDays(weekStart, 6);
    const clampedEnd = weekEnd > todayISO ? todayISO : weekEnd;
    const dates: string[] = [];
    let cursor = weekStart;
    while (cursor <= clampedEnd) {
      dates.push(cursor);
      cursor = addDays(cursor, 1);
    }

    const stats = getWindowCompletionStats(habits, lookup, dates);
    const prevRate = points.length > 0 ? points[points.length - 1].rate : stats.rate;
    points.push({
      key: weekStart,
      label: w === 0 ? 'Minggu Ini' : formatShortDateID(weekStart),
      sublabel: `${formatShortDateID(weekStart)} – ${formatShortDateID(clampedEnd)}`,
      rate: stats.rate,
      completed: stats.completed,
      target: stats.target,
      delta: points.length === 0 ? 0 : round1(stats.rate - prevRate),
    });
  }

  return points;
}

export function getMonthlyTrendSeries(
  habits: Habit[],
  lookup: Map<string, boolean>,
  todayISO: string,
  monthsCount = 6
): TrendPoint[] {
  const today = parseISODate(todayISO);
  const points: TrendPoint[] = [];

  for (let m = monthsCount - 1; m >= 0; m--) {
    const ref = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const year = ref.getFullYear();
    const month = ref.getMonth();
    const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
    const dates: string[] = [];

    for (let d = 1; d <= lastDayOfMonth; d++) {
      const iso = toISODate(new Date(year, month, d));
      if (iso > todayISO) break;
      dates.push(iso);
    }

    const stats = getWindowCompletionStats(habits, lookup, dates);
    const prevRate = points.length > 0 ? points[points.length - 1].rate : stats.rate;
    points.push({
      key: `${year}-${pad2(month + 1)}`,
      label: formatMonthLabelID(year, month),
      sublabel: `${SHORT_MONTHS_ID[month]} ${year}`,
      rate: stats.rate,
      completed: stats.completed,
      target: stats.target,
      delta: points.length === 0 ? 0 : round1(stats.rate - prevRate),
    });
  }

  return points;
}

export function getDashboardKPIs(
  habits: Habit[],
  lookup: Map<string, boolean>,
  todayISO: string
): DashboardKPIs {
  const activeHabits = habits.filter((h) => !h.archived);
  const todayStats = getWindowCompletionStats(activeHabits, lookup, [todayISO]);

  const thisWeekDates = getDaysRange(addDays(todayISO, -6), 7);
  const prevWeekDates = getDaysRange(addDays(todayISO, -13), 7);
  const thisWeekStats = getWindowCompletionStats(activeHabits, lookup, thisWeekDates);
  const prevWeekStats = getWindowCompletionStats(activeHabits, lookup, prevWeekDates);

  const thisMonthDates = getDaysRange(addDays(todayISO, -29), 30);
  const prevMonthDates = getDaysRange(addDays(todayISO, -59), 30);
  const thisMonthStats = getWindowCompletionStats(activeHabits, lookup, thisMonthDates);
  const prevMonthStats = getWindowCompletionStats(activeHabits, lookup, prevMonthDates);

  let bestActiveStreak = 0;
  for (const habit of activeHabits) {
    const { currentStreak } = calculateHabitStreaks(habit, lookup, todayISO);
    if (currentStreak > bestActiveStreak) {
      bestActiveStreak = currentStreak;
    }
  }

  return {
    todayCompleted: todayStats.completed,
    todayTotal: todayStats.target,
    todayRate: todayStats.rate,
    weeklyRate: thisWeekStats.rate,
    weeklyDelta: round1(thisWeekStats.rate - prevWeekStats.rate),
    monthlyRate: thisMonthStats.rate,
    monthlyDelta: round1(thisMonthStats.rate - prevMonthStats.rate),
    bestActiveStreak,
    totalActiveHabits: activeHabits.length,
  };
}

export function getHabitPerformanceList(
  habits: Habit[],
  lookup: Map<string, boolean>,
  todayISO: string
): HabitPerformance[] {
  const activeHabits = habits.filter((h) => !h.archived);
  const weekDates = getDaysRange(addDays(todayISO, -6), 7);
  const prevWeekDates = getDaysRange(addDays(todayISO, -13), 7);
  const monthDates = getDaysRange(addDays(todayISO, -29), 30);

  return activeHabits.map((habit) => {
    const weekStats = getWindowCompletionStats([habit], lookup, weekDates);
    const prevWeekStats = getWindowCompletionStats([habit], lookup, prevWeekDates);
    const monthStats = getWindowCompletionStats([habit], lookup, monthDates);
    const { currentStreak, bestStreak } = calculateHabitStreaks(habit, lookup, todayISO);
    const trendDelta = round1(weekStats.rate - prevWeekStats.rate);
    const trendDirection = trendDelta > 2 ? 'up' : trendDelta < -2 ? 'down' : 'flat';

    return {
      habit,
      weight: getHabitWeight(habit),
      weeklyCompleted: weekStats.completed,
      weeklyTarget: Math.min(habit.targetDaysPerWeek, weekStats.target || 7),
      weeklyRate: weekStats.rate,
      monthlyRate: monthStats.rate,
      currentStreak,
      bestStreak,
      trendDelta,
      trendDirection,
    };
  });
}

/**
 * Separates completion percentage per weekday (Senin, Selasa, Rabu, Kamis, Jumat, Sabtu, Minggu)
 * using weighted habit contributions and 1-decimal precision.
 */
export function getWeekdayPerformanceBreakdown(
  habits: Habit[],
  lookup: Map<string, boolean>,
  dates: string[]
): WeekdayStat[] {
  const activeHabits = habits.filter((h) => !h.archived);
  const orderedDayIndices = [1, 2, 3, 4, 5, 6, 0] as const; // Senin -> Minggu

  const buckets = new Map<
    number,
    { completed: number; total: number; weightedCompleted: number; weightedTotal: number }
  >();
  for (const d of orderedDayIndices) {
    buckets.set(d, { completed: 0, total: 0, weightedCompleted: 0, weightedTotal: 0 });
  }

  for (const dateISO of dates) {
    const dayIdx = parseISODate(dateISO).getDay();
    const bucket = buckets.get(dayIdx);
    if (!bucket) continue;

    for (const habit of activeHabits) {
      const done = isCompletedOnDate(lookup, habit.id, dateISO);
      if (!done && !isHabitScheduledOnDate(habit, dateISO)) continue;
      const w = getHabitWeight(habit);
      bucket.total += 1;
      bucket.weightedTotal += w;
      if (done) {
        bucket.completed += 1;
        bucket.weightedCompleted += w;
      }
    }
  }

  return orderedDayIndices.map((dayIndex) => {
    const b = buckets.get(dayIndex)!;
    const rate =
      b.weightedTotal === 0 ? 0 : round1((b.weightedCompleted / b.weightedTotal) * 100);
    return {
      dayIndex,
      dayName: FULL_DAYS_ID[dayIndex],
      shortName: SHORT_DAYS_ID[dayIndex],
      rate,
      completedCount: b.completed,
      totalCount: b.total,
    };
  });
}

export function getCategoryStats(
  habits: Habit[],
  lookup: Map<string, boolean>,
  todayISO: string
): CategoryStat[] {
  const activeHabits = habits.filter((h) => !h.archived);
  const monthDates = getDaysRange(addDays(todayISO, -29), 30);
  const results: CategoryStat[] = [];

  for (const category of HABIT_CATEGORIES as readonly HabitCategory[]) {
    const catHabits = activeHabits.filter((h) => h.category === category);
    if (catHabits.length === 0) continue;
    const stats = getWindowCompletionStats(catHabits, lookup, monthDates);
    results.push({
      category,
      habitCount: catHabits.length,
      rate30Days: stats.rate,
      completed30Days: stats.completed,
    });
  }

  return results.sort((a, b) => b.rate30Days - a.rate30Days);
}

export function getConsistencyHeatmap(
  habits: Habit[],
  lookup: Map<string, boolean>,
  todayISO: string,
  daysCount = 84
): HeatmapCell[] {
  const startISO = addDays(todayISO, -(daysCount - 1));
  const dates = getDaysRange(startISO, daysCount);

  return dates.map((dateISO) => {
    const stats = getWindowCompletionStats(habits, lookup, [dateISO]);
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (stats.rate >= 85) level = 4;
    else if (stats.rate >= 60) level = 3;
    else if (stats.rate >= 35) level = 2;
    else if (stats.rate > 0) level = 1;

    return {
      date: dateISO,
      rate: stats.rate,
      completed: stats.completed,
      total: stats.target,
      level,
    };
  });
}

export function getDueReminders(params: {
  habits: Habit[];
  lookup: Map<string, boolean>;
  now: Date;
  notificationsEnabled: boolean;
  dailySummaryTime: string;
  triggeredKeys: Set<string>;
}): Array<{ key: string; title: string; body: string; time: string; habitId?: string }> {
  const { habits, lookup, now, notificationsEnabled, dailySummaryTime, triggeredKeys } = params;
  if (!notificationsEnabled) return [];

  const todayISO = toISODate(now);
  const currentHHMM = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const due: Array<{ key: string; title: string; body: string; time: string; habitId?: string }> = [];

  for (const habit of habits) {
    if (habit.archived || !habit.reminderEnabled || !habit.reminderTime) continue;
    if (!isHabitScheduledOnDate(habit, todayISO)) continue;
    if (isCompletedOnDate(lookup, habit.id, todayISO)) continue;

    if (habit.reminderTime === currentHHMM) {
      const key = `habit_${habit.id}_${todayISO}_${currentHHMM}`;
      if (!triggeredKeys.has(key)) {
        due.push({
          key,
          habitId: habit.id,
          time: currentHHMM,
          title: `Pengingat Kebiasaan: ${habit.title}`,
          body: `Waktunya menyelesaikan "${habit.title}" (${habit.category}) untuk menjaga konsistensi hari ini.`,
        });
      }
    }
  }

  if (dailySummaryTime && dailySummaryTime === currentHHMM) {
    const summaryKey = `summary_${todayISO}_${currentHHMM}`;
    if (!triggeredKeys.has(summaryKey)) {
      const stats = getWindowCompletionStats(habits, lookup, [todayISO]);
      if (stats.completed < stats.target) {
        due.push({
          key: summaryKey,
          time: currentHHMM,
          title: 'Ringkasan Pengingat Harian',
          body: `Anda telah menyelesaikan ${stats.completed} dari ${stats.target} kebiasaan hari ini (${formatPercentID(stats.rate)}).`,
        });
      }
    }
  }

  return due;
}

export function sanitizeHabitTitle(raw: string): string {
  return raw.trim().slice(0, 80);
}

export function isValidTimeHHMM(value: string): boolean {
  return /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
}

export interface MonthCalendarDay {
  dateISO: string;
  dayNumber: number;
  dayShort: string;
  isToday: boolean;
  isFuture: boolean;
  weekIndex: number;
}

export interface MonthCalendarWeek {
  weekNumber: number;
  label: string;
  days: MonthCalendarDay[];
}

export interface DailySummaryCell {
  dateISO: string;
  completedCount: number;
  totalCount: number;
  rate: number;
}

const DAY_2CHAR_ID = ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'] as const;

export function getMonthCalendarGrid(
  year: number,
  monthZeroIndexed: number,
  todayISO: string
): {
  monthTitle: string;
  year: number;
  monthZeroIndexed: number;
  days: MonthCalendarDay[];
  weeks: MonthCalendarWeek[];
} {
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const monthTitle = new Intl.DateTimeFormat('id-ID', { month: 'long' })
    .format(new Date(year, monthZeroIndexed, 1))
    .toUpperCase();

  const days: MonthCalendarDay[] = [];
  const weeks: MonthCalendarWeek[] = [];

  let weekIndex = 1;
  let currentWeekDays: MonthCalendarDay[] = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, monthZeroIndexed, d);
    const dateISO = toISODate(dt);
    const jsDay = dt.getDay(); // 0=Sun..6=Sat

    const dayObj: MonthCalendarDay = {
      dateISO,
      dayNumber: d,
      dayShort: DAY_2CHAR_ID[jsDay],
      isToday: dateISO === todayISO,
      isFuture: dateISO > todayISO,
      weekIndex,
    };

    days.push(dayObj);
    currentWeekDays.push(dayObj);

    if (jsDay === 0 || d === daysInMonth) {
      weeks.push({
        weekNumber: weekIndex,
        label: `WEEK ${weekIndex}`,
        days: currentWeekDays,
      });
      weekIndex += 1;
      currentWeekDays = [];
    }
  }

  return {
    monthTitle,
    year,
    monthZeroIndexed,
    days,
    weeks,
  };
}

export function getDailySummaryForDates(
  habits: Habit[],
  lookup: Map<string, boolean>,
  dateISOs: string[]
): DailySummaryCell[] {
  const activeHabits = habits.filter((h) => !h.archived);
  return dateISOs.map((dateISO) => {
    if (activeHabits.length === 0) {
      return { dateISO, completedCount: 0, totalCount: 0, rate: 0 };
    }
    const stats = getWindowCompletionStats(activeHabits, lookup, [dateISO]);
    return {
      dateISO,
      completedCount: stats.completed,
      totalCount: stats.target,
      rate: stats.rate,
    };
  });
}
