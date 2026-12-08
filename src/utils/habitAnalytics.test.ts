import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  buildCompletionLookup,
  calculateGlobalActivityStreak,
  calculateHabitStreaks,
  formatPercentID,
  getConsistencyHeatmap,
  getDailySummaryForDates,
  getDailyTrendSeries,
  getDashboardKPIs,
  getDueReminders,
  getHabitWeight,
  getMonthCalendarGrid,
  getMonthlyTrendSeries,
  getWeekdayPerformanceBreakdown,
  getWeeklyTrendSeries,
  inferHabitCategoryFromTitle,
  isValidTimeHHMM,
  sanitizeHabitTitle,
} from './habitAnalytics';
import type { Habit, HabitLog } from '../types/habit';

function makeHabit(id: string, overrides: Partial<Habit> = {}): Habit {
  return {
    id,
    ownerId: 'u1',
    title: 'Tes Kebiasaan',
    category: 'Fokus',
    frequency: 'daily',
    targetDaysPerWeek: 7,
    reminderTime: '08:00',
    reminderEnabled: true,
    accentColor: 'emerald',
    archived: false,
    createdAtMs: 1000,
    updatedAtMs: 1000,
    ...overrides,
  };
}

function makeLog(habitId: string, date: string, completed = true): HabitLog {
  return {
    id: `${habitId}_${date}`,
    ownerId: 'u1',
    habitId,
    date,
    completed,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };
}

test('calculateHabitStreaks computes active and best streaks accurately', () => {
  const today = '2026-12-08';
  const habit = makeHabit('h1');
  const logs = [
    makeLog('h1', '2026-12-08'),
    makeLog('h1', '2026-12-07'),
    makeLog('h1', '2026-12-06'),
    makeLog('h1', '2026-12-04'),
    makeLog('h1', '2026-12-03'),
    makeLog('h1', '2026-12-02'),
    makeLog('h1', '2026-12-01'),
  ];
  const lookup = buildCompletionLookup(logs);
  const res = calculateHabitStreaks(habit, lookup, today);
  assert.equal(res.currentStreak, 3);
  assert.equal(res.bestStreak, 4);
});

test('getDashboardKPIs calculates decimal-precise positive and negative weekly deltas', () => {
  const today = '2026-12-08';
  const habit = makeHabit('h1');
  const logs: HabitLog[] = [];

  for (let i = 0; i < 7; i++) {
    logs.push(makeLog('h1', addDays(today, -i)));
  }
  logs.push(makeLog('h1', addDays(today, -7)));
  logs.push(makeLog('h1', addDays(today, -8)));

  const lookup = buildCompletionLookup(logs);
  const kpis = getDashboardKPIs([habit], lookup, today);

  assert.equal(kpis.weeklyRate, 100);
  // prev week: 2/7 = 28.6% -> delta = +71.4
  assert.equal(kpis.weeklyDelta, 71.4);
  assert.equal(kpis.todayCompleted, 1);
  assert.equal(kpis.todayTotal, 1);
});

test('weighted habit percentages reflect custom habit priority weights with decimal comma formatting', () => {
  const today = '2026-12-08';
  const sholat = makeHabit('h_sholat', { title: 'Sholat Berjamaah' }); // 4.0
  const gym = makeHabit('h_gym', { title: 'Gym' }); // 3.5
  const air = makeHabit('h_air', { title: 'Minum Air Putih Minim 5 Liter' }); // 3.0
  const lari = makeHabit('h_lari', { title: 'Lari/Jogging' }); // 3.0
  const makan = makeHabit('h_makan', { title: 'Makan Sehat' }); // 2.5
  const bangun = makeHabit('h_bangun', { title: 'Bangun Tidur Jam 04.00' }); // 2.0
  const futsal = makeHabit('h_futsal', { title: 'Futsal/Sepak Bola' }); // 2.0
  const basket = makeHabit('h_basket', { title: 'Basket' }); // 2.0
  const lainnya = makeHabit('h_other', { title: 'Baca Buku 20 Halaman' }); // 1.5

  assert.equal(getHabitWeight(sholat), 4.0);
  assert.equal(getHabitWeight(gym), 3.5);
  assert.equal(getHabitWeight(air), 3.0);
  assert.equal(getHabitWeight(lari), 3.0);
  assert.equal(getHabitWeight(makan), 2.5);
  assert.equal(getHabitWeight(bangun), 2.0);
  assert.equal(getHabitWeight(futsal), 2.0);
  assert.equal(getHabitWeight(basket), 2.0);
  assert.equal(getHabitWeight(lainnya), 1.5);

  // Sholat (4.0) vs Lainnya (1.5): completing only Sholat = 4.0 / 5.5 = 72.7%
  const lookupSholatOnly = buildCompletionLookup([makeLog('h_sholat', today)]);
  const summarySholat = getDailySummaryForDates([sholat, lainnya], lookupSholatOnly, [today]);
  assert.equal(summarySholat[0].rate, 72.7);
  assert.equal(formatPercentID(summarySholat[0].rate), '72,7%');

  // Completing only Lainnya = 1.5 / 5.5 = 27.3%
  const lookupOtherOnly = buildCompletionLookup([makeLog('h_other', today)]);
  const summaryOther = getDailySummaryForDates([sholat, lainnya], lookupOtherOnly, [today]);
  assert.equal(summaryOther[0].rate, 27.3);
  assert.equal(formatPercentID(summaryOther[0].rate), '27,3%');
});

test('getWeekdayPerformanceBreakdown separates Senin through Minggu percentages accurately', () => {
  // 2026-12-07 is Senin, 2026-12-08 is Selasa
  const h1 = makeHabit('h1', { title: 'Sholat Berjamaah' }); // 4.0
  const h2 = makeHabit('h2', { title: 'Baca Buku' }); // 1.5
  const lookup = buildCompletionLookup([
    makeLog('h1', '2026-12-07'),
    makeLog('h2', '2026-12-07'),
    makeLog('h1', '2026-12-08'),
  ]);
  const breakdown = getWeekdayPerformanceBreakdown([h1, h2], lookup, ['2026-12-07', '2026-12-08']);
  assert.equal(breakdown.length, 7);
  assert.equal(breakdown[0].dayName, 'Senin');
  assert.equal(breakdown[0].rate, 100);
  assert.equal(breakdown[1].dayName, 'Selasa');
  assert.equal(breakdown[1].rate, 72.7);
  assert.equal(breakdown[6].dayName, 'Minggu');
  assert.equal(breakdown[6].rate, 0);
});

test('inferHabitCategoryFromTitle assigns appropriate categories automatically', () => {
  assert.equal(inferHabitCategoryFromTitle('Minum Air 5 Liter'), 'Kesehatan');
  assert.equal(inferHabitCategoryFromTitle('Lari Pagi 30 Menit'), 'Kebugaran');
  assert.equal(inferHabitCategoryFromTitle('Baca Buku 20 Halaman'), 'Pembelajaran');
  assert.equal(inferHabitCategoryFromTitle('Sholat Berjamaah'), 'Mindfulness');
});

test('getWeeklyTrendSeries and getMonthlyTrendSeries return ordered points with deltas', () => {
  const today = '2026-12-08';
  const habit = makeHabit('h1');
  const logs = [
    makeLog('h1', '2026-12-08'),
    makeLog('h1', '2026-12-07'),
    makeLog('h1', '2026-11-15'),
  ];
  const lookup = buildCompletionLookup(logs);

  const weekly = getWeeklyTrendSeries([habit], lookup, today, 4);
  assert.equal(weekly.length, 4);
  assert.equal(weekly[3].label, 'Minggu Ini');

  const monthly = getMonthlyTrendSeries([habit], lookup, today, 3);
  assert.equal(monthly.length, 3);
  assert.equal(monthly[2].key, '2026-12');
});

test('getConsistencyHeatmap builds exact grid length and intensity levels', () => {
  const today = '2026-12-08';
  const habit = makeHabit('h1');
  const lookup = buildCompletionLookup([makeLog('h1', today)]);
  const cells = getConsistencyHeatmap([habit], lookup, today, 84);
  assert.equal(cells.length, 84);
  assert.equal(cells[83].date, today);
  assert.equal(cells[83].level, 4);
  assert.equal(cells[0].level, 0);
});

test('getDueReminders triggers only for uncompleted habits matching current HH:MM once', () => {
  const now = new Date('2026-12-08T08:00:00');
  const h1 = makeHabit('h1', { title: 'Minum Air', reminderTime: '08:00', reminderEnabled: true });
  const h2 = makeHabit('h2', { title: 'Membaca', reminderTime: '08:00', reminderEnabled: true });
  const lookup = buildCompletionLookup([makeLog('h2', '2026-12-08')]);
  const triggered = new Set<string>();

  const alerts = getDueReminders({
    habits: [h1, h2],
    lookup,
    now,
    notificationsEnabled: true,
    dailySummaryTime: '20:00',
    triggeredKeys: triggered,
  });

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].habitId, 'h1');

  triggered.add(alerts[0].key);
  const second = getDueReminders({
    habits: [h1, h2],
    lookup,
    now,
    notificationsEnabled: true,
    dailySummaryTime: '20:00',
    triggeredKeys: triggered,
  });
  assert.equal(second.length, 0);
});

test('sanitizeHabitTitle and isValidTimeHHMM enforce bounds', () => {
  assert.equal(sanitizeHabitTitle('  Membaca  '), 'Membaca');
  assert.equal(sanitizeHabitTitle('a'.repeat(120)).length, 80);
  assert.equal(isValidTimeHHMM('07:30'), true);
  assert.equal(isValidTimeHHMM('24:00'), false);
});

test('newly created habit does not deflate historical completion rates', () => {
  const today = '2026-12-08';
  const oldHabit = makeHabit('h_old', { createdAtMs: new Date('2026-11-01T00:00:00').getTime() });
  const newHabit = makeHabit('h_new', { createdAtMs: new Date('2026-12-08T08:00:00').getTime() });
  const lookup = buildCompletionLookup([makeLog('h_old', '2026-12-01')]);
  const weekly = getWeeklyTrendSeries([oldHabit, newHabit], lookup, today, 2);
  assert.equal(weekly[0].target, 7);
});

test('calculateGlobalActivityStreak starts at 1 on day 1 and increments to 2 on next day activity', () => {
  const day1 = '2026-12-08';
  const day2 = '2026-12-09';

  const emptyRes = calculateGlobalActivityStreak([], day1);
  assert.equal(emptyRes.streakDays, 0);
  assert.equal(emptyRes.completedToday, false);
  assert.equal(emptyRes.nextTargetDays, 1);

  const day1Logs = [makeLog('h1', day1), makeLog('h2', day1)];
  const day1Res = calculateGlobalActivityStreak(day1Logs, day1);
  assert.equal(day1Res.streakDays, 1);
  assert.equal(day1Res.completedToday, true);
  assert.equal(day1Res.nextTargetDays, 2);

  const day2Pending = calculateGlobalActivityStreak(day1Logs, day2);
  assert.equal(day2Pending.streakDays, 1);
  assert.equal(day2Pending.completedToday, false);
  assert.equal(day2Pending.nextTargetDays, 2);

  const day2Logs = [...day1Logs, makeLog('h1', day2)];
  const day2Done = calculateGlobalActivityStreak(day2Logs, day2);
  assert.equal(day2Done.streakDays, 2);
  assert.equal(day2Done.completedToday, true);
  assert.equal(day2Done.nextTargetDays, 3);
});

test('getMonthCalendarGrid builds full real-time month days grouped into weeks', () => {
  const grid = getMonthCalendarGrid(2026, 11, '2026-12-08');
  assert.equal(grid.monthTitle, 'DESEMBER');
  assert.equal(grid.days.length, 31);
  assert.equal(grid.days[7].dateISO, '2026-12-08');
  assert.equal(grid.days[7].isToday, true);
  assert.equal(grid.days[7].isFuture, false);
  assert.equal(grid.days[8].isFuture, true);
  assert.equal(grid.weeks[0].label, 'WEEK 1');
  assert.equal(grid.weeks.reduce((acc, w) => acc + w.days.length, 0), 31);
});

test('getDailySummaryForDates counts completions per day accurately', () => {
  const h1 = makeHabit('h1');
  const h2 = makeHabit('h2');
  const lookup = buildCompletionLookup([makeLog('h1', '2026-12-08')]);
  const summary = getDailySummaryForDates([h1, h2], lookup, ['2026-12-07', '2026-12-08']);
  assert.equal(summary[0].completedCount, 0);
  assert.equal(summary[0].rate, 0);
  assert.equal(summary[1].completedCount, 1);
  assert.equal(summary[1].totalCount, 2);
  assert.equal(summary[1].rate, 50);
});

test('getDailySummaryForDates matches getDailyTrendSeries when a new habit is created today', () => {
  const today = '2026-12-08';
  const yesterday = '2026-12-07';
  const existingHabit = makeHabit('h1', {
    title: 'Sholat Berjamaah',
    createdAtMs: new Date('2026-12-01T08:00:00').getTime(),
  });
  const brandNewHabit = makeHabit('h2', {
    title: 'Gym',
    createdAtMs: new Date('2026-12-08T09:00:00').getTime(),
  });
  const lookup = buildCompletionLookup([
    makeLog('h1', yesterday),
    makeLog('h1', today),
  ]);

  const summary = getDailySummaryForDates(
    [existingHabit, brandNewHabit],
    lookup,
    [yesterday, today]
  );
  const trend = getDailyTrendSeries([existingHabit, brandNewHabit], lookup, today, 2);

  assert.equal(summary[0].rate, trend[0].rate);
  assert.equal(summary[0].rate, 100);
  assert.equal(summary[1].rate, trend[1].rate);
  // Sholat (4.0) / (4.0 + 3.5) = 53.3%
  assert.equal(summary[1].rate, 53.3);
});
