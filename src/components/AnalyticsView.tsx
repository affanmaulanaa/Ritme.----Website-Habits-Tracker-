import { useMemo, useState } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import type {
  CategoryStat,
  Habit,
  HabitLog,
  HabitPerformance,
} from '../types/habit';
import {
  formatPercentID,
  formatShortDateID,
  round1,
  type GlobalStreakSummary,
} from '../utils/habitAnalytics';
import { StreakFire } from './StreakFire';

interface AnalyticsViewProps {
  habits: Habit[];
  logs: HabitLog[];
  performances: HabitPerformance[];
  categoryStats: CategoryStat[];
  globalStreak: GlobalStreakSummary;
}

export function AnalyticsView({
  habits,
  logs,
  performances,
  globalStreak,
}: AnalyticsViewProps) {
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all');

  const totalCompletedSessions = useMemo(
    () => logs.filter((l) => l.completed).length,
    [logs]
  );

  const avg30DayRate = useMemo(() => {
    if (performances.length === 0) return 0;
    const weightedSum = performances.reduce(
      (acc, p) => acc + p.monthlyRate * p.weight,
      0
    );
    const totalWeight = performances.reduce((acc, p) => acc + p.weight, 0);
    return totalWeight > 0 ? round1(weightedSum / totalWeight) : 0;
  }, [performances]);

  const topHabit = useMemo(() => {
    if (performances.length === 0) return null;
    return [...performances].sort((a, b) => b.monthlyRate - a.monthlyRate)[0];
  }, [performances]);

  const habitMap = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const h of habits) map.set(h.id, h);
    return map;
  }, [habits]);

  const recentActivityByDate = useMemo(() => {
    const completedLogs = logs.filter((l) => {
      if (!l.completed) return false;
      if (selectedHabitId !== 'all' && l.habitId !== selectedHabitId) return false;
      return habitMap.has(l.habitId);
    });

    const grouped = new Map<string, Array<{ logId: string; title: string }>>();
    for (const l of completedLogs) {
      const habit = habitMap.get(l.habitId);
      if (!habit) continue;
      const list = grouped.get(l.date) ?? [];
      list.push({ logId: l.id, title: habit.title });
      grouped.set(l.date, list);
    }

    return Array.from(grouped.entries())
      .sort(([dateA], [dateB]) => (dateA < dateB ? 1 : -1))
      .slice(0, 20);
  }, [habitMap, logs, selectedHabitId]);

  return (
    <div className="space-y-6">
      {/* 4-column summary metrics */}
      <section
        aria-label="Ringkasan Evaluasi Jangka Panjang"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="ritme-liquid-glass-subtle rounded-[22px] p-5">
          <div className="text-xs font-medium text-[#6F5E4E]">
            Total Aktivitas Selesai
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#2B2118]">
            {totalCompletedSessions}
          </div>
        </div>

        <div className="ritme-liquid-glass-subtle rounded-[22px] p-5">
          <div className="text-xs font-medium text-[#6F5E4E]">
            Rata-Rata Konsistensi (30 Hari)
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#2B2118]">
            {formatPercentID(avg30DayRate)}
          </div>
        </div>

        <div className="ritme-liquid-glass-subtle rounded-[22px] p-5">
          <div className="text-xs font-medium text-[#6F5E4E]">
            Rekor Api Terbaik
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#2B2118]">
              {globalStreak.bestStreakDays} hari
            </span>
            <StreakFire days={globalStreak.bestStreakDays} showLabel={false} compact />
          </div>
        </div>

        <div className="ritme-liquid-glass-subtle rounded-[22px] p-5">
          <div className="text-xs font-medium text-[#6F5E4E]">
            Kebiasaan Terkonsisten
          </div>
          <div className="mt-2 text-sm font-semibold text-[#2B2118] truncate">
            {topHabit ? topHabit.habit.title : 'Belum ada data'}
          </div>
          {topHabit && (
            <div className="text-xs font-mono tabular-nums text-[#9C4D25] font-medium mt-0.5">
              {formatPercentID(topHabit.monthlyRate)} dalam 30 hari
            </div>
          )}
        </div>
      </section>

      {/* Per-Habit Performance Evaluation Table (Zero Category Column) */}
      <section
        aria-label="Evaluasi Performa per Kebiasaan"
        className="ritme-liquid-glass-subtle rounded-[24px] overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#4A3422]/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-[#2B2118]">
              Evaluasi Performa per Kebiasaan
            </h2>
            <p className="text-xs text-[#6F5E4E] mt-0.5">
              Perbandingan keberhasilan mingguan, bulanan, rekor terpanjang, dan arah tren
            </p>
          </div>
        </div>

        {performances.length === 0 ? (
          <p className="px-6 py-10 text-xs text-[#6F5E4E] text-center">
            Belum ada kebiasaan yang dievaluasi. Tambahkan kebiasaan dari Dasbor Utama.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#4A3422]/[0.08] bg-[#FBF6EE]/60 text-[11px] sm:text-xs font-medium text-[#6F5E4E]">
                  <th className="py-3 pl-4 pr-2 sm:px-6">Kebiasaan</th>
                  <th className="py-3 px-1.5 sm:px-4 text-right whitespace-nowrap">
                    <span className="sm:hidden">7H</span>
                    <span className="hidden sm:inline">Mingguan</span>
                  </th>
                  <th className="py-3 px-1.5 sm:px-4 text-right whitespace-nowrap">
                    <span className="sm:hidden">30H</span>
                    <span className="hidden sm:inline">Bulanan</span>
                  </th>
                  <th className="py-3 px-1.5 sm:px-4 text-right whitespace-nowrap">Rekor</th>
                  <th className="py-3 pl-1.5 pr-4 sm:px-6 text-right whitespace-nowrap">
                    <span className="sm:hidden">Tren</span>
                    <span className="hidden sm:inline">Perubahan</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4A3422]/[0.06] text-xs sm:text-sm">
                {performances.map((item) => (
                  <tr
                    key={item.habit.id}
                    className="hover:bg-[#9C4D25]/[0.04] transition-colors"
                  >
                    <td className="py-3 sm:py-3.5 pl-4 pr-2 sm:px-6 font-medium text-[#2B2118] max-w-[130px] sm:max-w-none truncate">
                      {item.habit.title}
                    </td>
                    <td className="py-3 sm:py-3.5 px-1.5 sm:px-4 text-right font-mono tabular-nums text-[11px] sm:text-xs text-[#2B2118] whitespace-nowrap">
                      {formatPercentID(item.weeklyRate)}
                    </td>
                    <td className="py-3 sm:py-3.5 px-1.5 sm:px-4 text-right font-mono tabular-nums text-[11px] sm:text-xs text-[#2B2118] whitespace-nowrap">
                      {formatPercentID(item.monthlyRate)}
                    </td>
                    <td className="py-3 sm:py-3.5 px-1.5 sm:px-4 text-right font-mono tabular-nums text-[11px] sm:text-xs text-[#2B2118] whitespace-nowrap">
                      {item.bestStreak}
                      <span className="sm:hidden">h</span>
                      <span className="hidden sm:inline"> hari</span>
                    </td>
                    <td className="py-3 sm:py-3.5 pl-1.5 pr-4 sm:px-6 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center justify-end gap-0.5 sm:gap-1 font-mono tabular-nums text-[11px] sm:text-xs font-semibold ${
                          item.trendDirection === 'up'
                            ? 'text-[#2F855A]'
                            : item.trendDirection === 'down'
                              ? 'text-[#D13B3B]'
                              : 'text-[#8C7A68]'
                        }`}
                      >
                        {item.trendDirection === 'up' ? (
                          <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                        ) : item.trendDirection === 'down' ? (
                          <TrendingDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                        ) : (
                          <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                        )}
                        <span>
                          <span className="sm:hidden">
                            {item.trendDelta > 0
                              ? formatPercentID(item.trendDelta, true)
                              : item.trendDelta < 0
                                ? formatPercentID(item.trendDelta)
                                : formatPercentID(0)}
                          </span>
                          <span className="hidden sm:inline">
                            {item.trendDelta > 0
                              ? `Naik ${formatPercentID(item.trendDelta, true)}`
                              : item.trendDelta < 0
                                ? `Turun ${formatPercentID(item.trendDelta)}`
                                : `Stabil ${formatPercentID(0)}`}
                          </span>
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Chronological Daily Activity Ledger (Full-Width Clean) */}
      <section
        aria-label="Riwayat Aktivitas Harian"
        className="ritme-liquid-glass-subtle rounded-[24px] overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#4A3422]/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-[#2B2118]">
              Riwayat Aktivitas Harian
            </h3>
            <p className="text-xs text-[#6F5E4E] mt-0.5">
              Catatan aktivitas yang menjaga api streak harian tetap menyala
            </p>
          </div>
          <label htmlFor="history-habit-filter" className="sr-only">
            Filter riwayat berdasarkan kebiasaan
          </label>
          <select
            id="history-habit-filter"
            value={selectedHabitId}
            onChange={(e) => setSelectedHabitId(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-full border border-[#4A3422]/[0.1] bg-[#FFFBF4]/85 text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-[#9C4D25]/40"
          >
            <option value="all">Semua Kebiasaan</option>
            {habits
              .filter((h) => !h.archived)
              .map((h) => (
                <option key={h.id} value={h.id}>
                  {h.title}
                </option>
              ))}
          </select>
        </div>

        {recentActivityByDate.length === 0 ? (
          <p className="px-6 py-10 text-xs text-[#6F5E4E] text-center">
            Belum ada catatan aktivitas yang diselesaikan.
          </p>
        ) : (
          <ul className="divide-y divide-[#4A3422]/[0.06] max-h-[380px] overflow-y-auto">
            {recentActivityByDate.map(([dateISO, items]) => (
              <li
                key={dateISO}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="text-xs font-mono tabular-nums font-semibold text-[#2B2118] shrink-0 w-24">
                  {formatShortDateID(dateISO)}
                </div>
                <div className="flex-1 text-xs text-[#5C4C3D]">
                  {items.map((item, idx) => (
                    <span key={item.logId}>
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-[#8C7A68]">
                          {' · '}
                        </span>
                      )}
                      <span className="font-medium text-[#2B2118]">{item.title}</span>
                    </span>
                  ))}
                </div>
                <div className="text-xs font-mono tabular-nums text-[#2F855A] font-semibold shrink-0">
                  {items.length} selesai
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
