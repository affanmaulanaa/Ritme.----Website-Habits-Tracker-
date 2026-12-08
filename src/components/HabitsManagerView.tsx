import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  HABIT_CATEGORIES,
  type Habit,
  type HabitCategory,
  type HabitPerformance,
} from '../types/habit';
import {
  formatPercentID,
  formatShortDateID,
  getDailySummaryForDates,
  getMonthCalendarGrid,
  getWeekdayPerformanceBreakdown,
  getWindowCompletionStats,
  inferHabitCategoryFromTitle,
  parseISODate,
} from '../utils/habitAnalytics';

interface HabitsManagerViewProps {
  performances: HabitPerformance[];
  lookup: Map<string, boolean>;
  todayISO: string;
  onToggleHabit: (habitId: string, dateISO: string) => void;
  onInlineCreateHabit: (
    title: string,
    category: HabitCategory,
    initialCheckedDateISO?: string
  ) => Promise<Habit>;
  onInlineRenameHabit: (habitId: string, title: string) => Promise<void>;
  onEditHabit: (habit: Habit) => void;
  onDeleteHabit: (habitId: string) => Promise<void>;
}

const MIN_VISIBLE_ROWS = 8;

export function HabitsManagerView({
  performances,
  lookup,
  todayISO,
  onToggleHabit,
  onInlineCreateHabit,
  onInlineRenameHabit,
  onEditHabit,
  onDeleteHabit,
}: HabitsManagerViewProps) {
  const todayDate = useMemo(() => parseISODate(todayISO), [todayISO]);
  const [viewYear, setViewYear] = useState(() => todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => todayDate.getMonth());
  const [searchQuery, setSearchQuery] = useState('');
  const [extraEmptyRows, setExtraEmptyRows] = useState(0);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftsRef = useRef<Record<string, string>>({});
  const focusedKeyRef = useRef<string | null>(null);
  const inFlightEmptyCreateRef = useRef<Map<string, Promise<Habit | null>>>(new Map());
  const pendingEmptyCellRef = useRef<{ rowKey: string; dateISO: string; at: number } | null>(null);
  const suppressCreatedClickRef = useRef<{ habitId: string; dateISO: string; until: number } | null>(null);

  useEffect(() => {
    const activeMap = new Map(
      performances.map((p) => [`habit:${p.habit.id}`, p.habit.title])
    );
    setDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (k.startsWith('empty:')) {
          next[k] = v;
        }
      }
      for (const [key, title] of activeMap.entries()) {
        if (focusedKeyRef.current === key && prev[key] !== undefined) {
          next[key] = prev[key];
        } else {
          next[key] = title;
        }
      }
      draftsRef.current = next;
      return next;
    });
  }, [performances]);

  const calendar = useMemo(
    () => getMonthCalendarGrid(viewYear, viewMonth, todayISO),
    [viewYear, viewMonth, todayISO]
  );

  const isCurrentMonth =
    viewYear === todayDate.getFullYear() && viewMonth === todayDate.getMonth();

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return performances;
    return performances.filter(({ habit }) =>
      habit.title.toLowerCase().includes(q)
    );
  }, [performances, searchQuery]);

  const hasActiveFilter = searchQuery.trim().length > 0;

  const rowItems = useMemo(() => {
    const items: Array<{ key: string; habit: Habit | null; rowNumber: number }> =
      filtered.map((p, idx) => ({
        key: `habit:${p.habit.id}`,
        habit: p.habit,
        rowNumber: idx + 1,
      }));

    if (!hasActiveFilter) {
      const targetRows = Math.max(
        MIN_VISIBLE_ROWS,
        filtered.length + extraEmptyRows
      );
      for (let i = filtered.length; i < targetRows; i++) {
        items.push({
          key: `empty:${i}`,
          habit: null,
          rowNumber: i + 1,
        });
      }
    }
    return items;
  }, [extraEmptyRows, filtered, hasActiveFilter]);

  const elapsedDaysInViewMonth = useMemo(
    () => calendar.days.filter((d) => !d.isFuture),
    [calendar.days]
  );

  const allHabits = useMemo(
    () => performances.map((p) => p.habit),
    [performances]
  );

  const dailySummary = useMemo(
    () =>
      getDailySummaryForDates(
        allHabits,
        lookup,
        calendar.days.map((d) => d.dateISO)
      ),
    [allHabits, calendar.days, lookup]
  );

  const monthlyTotals = useMemo(() => {
    const elapsedISOs = elapsedDaysInViewMonth.map((d) => d.dateISO);
    const stats = getWindowCompletionStats(allHabits, lookup, elapsedISOs);
    return {
      completed: stats.completed,
      possible: stats.target,
      rate: stats.rate,
    };
  }, [allHabits, elapsedDaysInViewMonth, lookup]);

  const weekdayBreakdown = useMemo(() => {
    const elapsedISOs = elapsedDaysInViewMonth.map((d) => d.dateISO);
    return getWeekdayPerformanceBreakdown(allHabits, lookup, elapsedISOs);
  }, [allHabits, elapsedDaysInViewMonth, lookup]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleCommitInlineInput = async (
    rowKey: string,
    habit: Habit | null
  ) => {
    const raw = (draftsRef.current[rowKey] ?? '').trim();
    if (habit) {
      if (!raw) {
        setDrafts((prev) => {
          const next = { ...prev, [rowKey]: habit.title };
          draftsRef.current = next;
          return next;
        });
        return;
      }
      if (raw !== habit.title) {
        await onInlineRenameHabit(habit.id, raw);
      }
      return;
    }

    if (!raw || inFlightEmptyCreateRef.current.has(rowKey)) {
      return;
    }

    const pendingCell = pendingEmptyCellRef.current;
    const matchedDateISO =
      pendingCell &&
      pendingCell.rowKey === rowKey &&
      performance.now() - pendingCell.at < 1000
        ? pendingCell.dateISO
        : undefined;
    if (matchedDateISO) {
      pendingEmptyCellRef.current = null;
    }

    const inferredCategory = inferHabitCategoryFromTitle(raw);
    setDrafts((prev) => {
      const next = { ...prev, [rowKey]: '' };
      draftsRef.current = next;
      return next;
    });

    const pendingPromise = onInlineCreateHabit(raw, inferredCategory, matchedDateISO)
      .then((created) => {
        if (created && matchedDateISO) {
          suppressCreatedClickRef.current = {
            habitId: created.id,
            dateISO: matchedDateISO,
            until: performance.now() + 450,
          };
        }
        return created;
      })
      .catch(() => null)
      .finally(() => {
        inFlightEmptyCreateRef.current.delete(rowKey);
      });
    inFlightEmptyCreateRef.current.set(rowKey, pendingPromise);
    await pendingPromise;
  };

  const handleCellClick = async (
    habit: Habit | null,
    rowKey: string,
    rowNumber: number,
    dateISO: string
  ) => {
    pendingEmptyCellRef.current = null;

    if (habit) {
      const suppressed = suppressCreatedClickRef.current;
      if (
        suppressed &&
        suppressed.habitId === habit.id &&
        suppressed.dateISO === dateISO &&
        performance.now() < suppressed.until
      ) {
        suppressCreatedClickRef.current = null;
        return;
      }
      onToggleHabit(habit.id, dateISO);
      return;
    }

    const existingPromise = inFlightEmptyCreateRef.current.get(rowKey);
    if (existingPromise) {
      const created = await existingPromise;
      if (created) {
        const suppressed = suppressCreatedClickRef.current;
        if (
          suppressed &&
          suppressed.habitId === created.id &&
          suppressed.dateISO === dateISO &&
          performance.now() < suppressed.until
        ) {
          suppressCreatedClickRef.current = null;
          return;
        }
        onToggleHabit(created.id, dateISO);
      }
      return;
    }

    const typedTitle = (draftsRef.current[rowKey] ?? '').trim();
    const title = typedTitle || `Kebiasaan ${rowNumber}`;
    const category = typedTitle
      ? inferHabitCategoryFromTitle(typedTitle)
      : HABIT_CATEGORIES[(rowNumber - 1) % HABIT_CATEGORIES.length];

    if (typedTitle) {
      setDrafts((prev) => {
        const next = { ...prev, [rowKey]: '' };
        draftsRef.current = next;
        return next;
      });
    }

    const pendingPromise = onInlineCreateHabit(title, category, dateISO)
      .then((created) => created)
      .catch(() => null)
      .finally(() => {
        inFlightEmptyCreateRef.current.delete(rowKey);
      });
    inFlightEmptyCreateRef.current.set(rowKey, pendingPromise);
    await pendingPromise;
  };

  return (
    <div className="space-y-5">
      {/* Main Enlarged My Habits + Checkboxes Matrix */}
      <section
        aria-label="Matriks Kebiasaan Bulanan"
        className="ritme-liquid-glass-subtle rounded-[24px] overflow-hidden"
      >
        {/* Warm Cream Toolbar: Month Switcher + Search + Tambah Baris */}
        <div className="px-5 py-4 border-b border-[#4A3422]/[0.08] bg-[#FBF6EE]/65 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Bulan sebelumnya"
                onClick={handlePrevMonth}
                className="p-2 rounded-full bg-[#FFFBF4]/85 border border-[#4A3422]/[0.1] text-[#4A3B2D] hover:text-[#9C4D25] hover:bg-[#FFFBF4] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-2 min-w-[160px] text-center">
                <h2 className="font-display text-lg font-bold tracking-tight text-[#2B2118]">
                  {calendar.monthTitle}{' '}
                  <span className="font-mono text-sm font-semibold text-[#6F5E4E]">
                    {calendar.year}
                  </span>
                </h2>
              </div>
              <button
                type="button"
                aria-label="Bulan berikutnya"
                onClick={handleNextMonth}
                className="p-2 rounded-full bg-[#FFFBF4]/85 border border-[#4A3422]/[0.1] text-[#4A3B2D] hover:text-[#9C4D25] hover:bg-[#FFFBF4] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {!isCurrentMonth && (
              <button
                type="button"
                onClick={() => {
                  setViewYear(todayDate.getFullYear());
                  setViewMonth(todayDate.getMonth());
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[#9C4D25]/12 text-[#9C4D25] hover:bg-[#9C4D25]/20 transition-colors"
              >
                Bulan Ini
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8C7A68] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="habit-search-input" className="sr-only">
                Cari kebiasaan
              </label>
              <input
                id="habit-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kebiasaan..."
                className="w-48 sm:w-56 pl-8 pr-3 py-2 text-xs rounded-full border border-[#4A3422]/[0.1] bg-[#FFFBF4]/85 text-[#2B2118] placeholder:text-[#8C7A68] focus:outline-none focus:ring-2 focus:ring-[#9C4D25]/40"
              />
            </div>

            <button
              type="button"
              onClick={() => setExtraEmptyRows((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full bg-[#9C4D25] hover:bg-[#823D1B] text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Baris</span>
            </button>
          </div>
        </div>

        {/* Enlarged Full-Width Calendar Matrix */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#4A3422]/[0.08] bg-[#FBF6EE]/55 text-[11px] font-semibold tracking-wider text-[#6F5E4E] uppercase">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-20 bg-[#F7EFE2]/95 backdrop-blur-md border-r border-[#4A3422]/[0.08] px-4 sm:px-5 py-3 min-w-[185px] sm:min-w-[265px] lg:min-w-[310px] align-middle"
                >
                  <div className="font-display text-base sm:text-[17px] font-bold normal-case tracking-tight text-[#2B2118]">
                    My Habits
                  </div>
                </th>

                {calendar.weeks.map((week, idx) => (
                  <th
                    key={week.label}
                    colSpan={week.days.length}
                    className={`py-2 px-1 text-center border-r border-[#4A3422]/[0.07] ${
                      idx % 2 === 0 ? 'bg-[#FFFBF4]/40' : 'bg-[#EADEC9]/45'
                    }`}
                  >
                    {week.label}
                  </th>
                ))}
              </tr>

              <tr className="border-b border-[#4A3422]/[0.08] bg-[#FBF6EE]/70 text-[11px] font-medium text-[#6F5E4E]">
                {calendar.days.map((day) => (
                  <th
                    key={day.dateISO}
                    className={`py-2 px-1 text-center min-w-[34px] sm:min-w-[36px] lg:min-w-[40px] w-[34px] sm:w-[36px] lg:w-[40px] border-r border-[#4A3422]/[0.05] ${
                      day.isToday ? 'bg-[#9C4D25]/12 text-[#9C4D25] font-bold' : ''
                    }`}
                  >
                    <div className="leading-tight">{day.dayShort}</div>
                    <div className="font-mono tabular-nums text-[11px] leading-tight mt-0.5">
                      {day.dayNumber}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#4A3422]/[0.06] text-sm">
              {rowItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={calendar.days.length + 1}
                    className="py-10 px-6 text-center text-xs text-[#6F5E4E]"
                  >
                    Tidak ada kebiasaan yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                rowItems.map(({ key, habit, rowNumber }) => {
                  const inputValue = drafts[key] ?? (habit ? habit.title : '');
                  return (
                    <tr
                      key={key}
                      className="group hover:bg-[#9C4D25]/[0.04] transition-colors h-12 lg:h-[52px]"
                    >
                      <td className="sticky left-0 z-10 bg-[#FFFBF4]/92 group-hover:bg-[#FAF1E4] backdrop-blur-md border-r border-[#4A3422]/[0.08] px-3 sm:px-4 py-1.5 transition-colors">
                        <div className="flex items-center gap-2 min-w-[165px] sm:min-w-[245px] lg:min-w-[285px]">
                          <span className="w-5 sm:w-6 text-right font-mono tabular-nums text-xs text-[#8C7A68] shrink-0">
                            {rowNumber}
                          </span>
                          <input
                            type="text"
                            value={inputValue}
                            aria-label={
                              habit
                                ? `Edit nama kebiasaan baris ${rowNumber}: ${habit.title}`
                                : `Tambah kebiasaan baru baris ${rowNumber}`
                            }
                            placeholder="Tulis kebiasaan..."
                            onFocus={() => {
                              focusedKeyRef.current = key;
                            }}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDrafts((prev) => {
                                const next = { ...prev, [key]: val };
                                draftsRef.current = next;
                                return next;
                              });
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              }
                            }}
                            onBlur={() => {
                              if (focusedKeyRef.current === key) {
                                focusedKeyRef.current = null;
                              }
                              handleCommitInlineInput(key, habit);
                            }}
                            className="flex-1 min-w-0 bg-transparent px-1.5 sm:px-2 py-1.5 text-sm font-medium text-[#2B2118] placeholder:text-[#A89885] rounded-lg focus:outline-none focus:bg-[#F2E7D6] focus:ring-2 focus:ring-[#9C4D25]/40"
                          />
                          {habit && (
                            <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                aria-label={`Pengaturan ${habit.title}`}
                                onClick={() => onEditHabit(habit)}
                                className="p-1.5 rounded-lg text-[#8C7A68] hover:text-[#9C4D25] hover:bg-[#9C4D25]/10"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Hapus ${habit.title}`}
                                onClick={() => onDeleteHabit(habit.id)}
                                className="p-1.5 rounded-lg text-[#8C7A68] hover:text-[#D13B3B] hover:bg-[#D13B3B]/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      {calendar.days.map((day) => {
                        const done =
                          habit !== null &&
                          lookup.get(`${habit.id}_${day.dateISO}`) === true;
                        return (
                          <td
                            key={day.dateISO}
                            className={`p-1 text-center border-r border-[#4A3422]/[0.04] ${
                              day.isToday ? 'bg-[#9C4D25]/[0.055]' : ''
                            }`}
                          >
                            <button
                              type="button"
                              disabled={day.isFuture}
                              aria-pressed={done}
                              aria-label={`${
                                habit ? habit.title : `Kebiasaan ${rowNumber}`
                              } pada ${formatShortDateID(day.dateISO)}: ${
                                done ? 'selesai' : 'belum selesai'
                              }`}
                              onPointerDown={() => {
                                if (!habit && !day.isFuture) {
                                  pendingEmptyCellRef.current = {
                                    rowKey: key,
                                    dateISO: day.dateISO,
                                    at: performance.now(),
                                  };
                                }
                              }}
                              onClick={() =>
                                handleCellClick(habit, key, rowNumber, day.dateISO)
                              }
                              className={`w-6 h-6 mx-auto rounded-[7px] border flex items-center justify-center transition-all duration-200 active:scale-90 disabled:opacity-25 disabled:cursor-not-allowed ${
                                done
                                  ? 'bg-[#2F855A] border-[#2F855A] text-white shadow-xs'
                                  : 'border-[#4A3422]/15 bg-[#FFFBF4]/90 hover:border-[#9C4D25] text-transparent'
                              }`}
                            >
                              {done && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>

            <tfoot className="border-t border-[#4A3422]/[0.09] bg-[#FBF6EE]/70 text-[11px] font-mono tabular-nums">
              <tr className="border-b border-[#4A3422]/[0.06]">
                <th className="sticky left-0 z-10 bg-[#F7EFE2]/95 backdrop-blur-md border-r border-[#4A3422]/[0.08] px-5 py-2.5 text-left font-sans text-xs font-semibold text-[#2B2118]">
                  Ringkasan Harian (Selesai)
                </th>
                {dailySummary.map((cell) => (
                  <td
                    key={cell.dateISO}
                    className={`py-2 text-center border-r border-[#4A3422]/[0.04] ${
                      cell.completedCount > 0
                        ? 'text-[#2F855A] font-semibold'
                        : 'text-[#8C7A68]'
                    }`}
                  >
                    {cell.completedCount}
                  </td>
                ))}
              </tr>
              <tr>
                <th className="sticky left-0 z-10 bg-[#F7EFE2]/95 backdrop-blur-md border-r border-[#4A3422]/[0.08] px-5 py-2.5 text-left font-sans text-xs font-medium text-[#6F5E4E]">
                  Persentase Harian
                </th>
                {dailySummary.map((cell) => (
                  <td
                    key={cell.dateISO}
                    className={`py-2 px-0.5 text-center border-r border-[#4A3422]/[0.04] text-[10px] ${
                      cell.rate > 0 ? 'text-[#2B2118] font-semibold' : 'text-[#A89885]'
                    }`}
                  >
                    {formatPercentID(cell.rate)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* ANALYTICS Placed Directly BELOW My Habits (Unified Mobile & Desktop vertical stack) */}
      <section
        aria-label="Analytics Kebiasaan dan Persentase per Hari"
        className="space-y-5 lg:space-y-6"
      >
        {/* Per-Habit Monthly Analytics */}
        <div className="ritme-liquid-glass-subtle rounded-[24px] overflow-hidden">
          <div className="px-5 sm:px-6 lg:px-7 py-4 border-b border-[#4A3422]/[0.08] flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-[18px] font-bold text-[#2B2118]">
                Analytics Kebiasaan ({calendar.monthTitle})
              </h3>
              <p className="text-xs sm:text-[13px] text-[#6F5E4E] mt-0.5">
                Ringkasan konsistensi masing-masing kebiasaan bulan ini
              </p>
            </div>
            <div className="text-right font-mono tabular-nums shrink-0">
              <div className="text-[11px] text-[#6F5E4E]">Total Bulan Ini</div>
              <div className="text-sm sm:text-base font-bold text-[#9C4D25]">
                {formatPercentID(monthlyTotals.rate)}{' '}
                <span className="text-xs font-normal text-[#6F5E4E]">
                  ({monthlyTotals.completed}/{monthlyTotals.possible})
                </span>
              </div>
            </div>
          </div>

          {allHabits.length === 0 ? (
            <p className="px-6 py-8 text-xs sm:text-sm text-[#6F5E4E] text-center">
              Tambahkan kebiasaan pada tabel My Habits di atas untuk melihat rincian analytics bulan ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#4A3422]/[0.08] bg-[#FBF6EE]/55 text-[11px] sm:text-xs font-medium text-[#6F5E4E]">
                    <th className="py-2.5 sm:py-3 px-4 sm:px-6">Kebiasaan</th>
                    <th className="py-2.5 sm:py-3 px-2.5 sm:px-3">Progres</th>
                    <th className="py-2.5 sm:py-3 px-2.5 sm:px-3 text-right">Total</th>
                    <th className="py-2.5 sm:py-3 px-4 sm:px-6 text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#4A3422]/[0.06] text-xs sm:text-sm">
                  {allHabits.map((habit, idx) => {
                    const elapsedISOs = elapsedDaysInViewMonth.map((d) => d.dateISO);
                    const rowStats = getWindowCompletionStats([habit], lookup, elapsedISOs);
                    return (
                      <tr key={habit.id} className="hover:bg-[#9C4D25]/[0.04] transition-colors">
                        <td className="py-3 sm:py-3.5 px-4 sm:px-6 font-medium text-[#2B2118]">
                          <span className="font-mono tabular-nums text-[#8C7A68] mr-2">
                            {idx + 1}.
                          </span>
                          {habit.title}
                        </td>
                        <td className="py-3 sm:py-3.5 px-2.5 sm:px-3">
                          <div className="w-24 sm:w-44 lg:w-56 h-2 rounded-full bg-[#4A3422]/[0.08] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#2F855A] transition-all duration-300 ease-out"
                              style={{ width: `${Math.min(100, rowStats.rate)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 sm:py-3.5 px-2.5 sm:px-3 text-right font-mono tabular-nums text-[#6F5E4E] whitespace-nowrap">
                          {rowStats.completed}/{rowStats.target}
                        </td>
                        <td className="py-3 sm:py-3.5 px-4 sm:px-6 text-right font-mono tabular-nums font-semibold text-[#2B2118] whitespace-nowrap">
                          {formatPercentID(rowStats.rate)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Separated Weekday Breakdown (Senin, Selasa, Rabu, Kamis, Jumat, Sabtu, Minggu) */}
        <div className="ritme-liquid-glass-subtle rounded-[24px] overflow-hidden">
          <div className="px-5 sm:px-6 lg:px-7 py-4 border-b border-[#4A3422]/[0.08]">
            <h3 className="font-display text-base sm:text-[18px] font-bold text-[#2B2118]">
              Persentase per Hari (Senin – Minggu)
            </h3>
            <p className="text-xs sm:text-[13px] text-[#6F5E4E] mt-0.5">
              Rincian pencapaian terpisah untuk setiap hari dalam sepekan
            </p>
          </div>

          <ul className="divide-y divide-[#4A3422]/[0.06]">
            {weekdayBreakdown.map((day) => (
              <li
                key={day.dayName}
                className="px-5 sm:px-6 lg:px-7 py-3 sm:py-3.5 flex items-center justify-between gap-4 sm:gap-6 hover:bg-[#9C4D25]/[0.04] transition-colors"
              >
                <div className="w-20 sm:w-28 shrink-0">
                  <div className="text-xs sm:text-sm font-semibold text-[#2B2118]">
                    {day.dayName}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#8C7A68]">
                    {day.completedCount}/{day.totalCount}
                  </div>
                </div>

                <div className="flex-1 h-2 sm:h-2.5 rounded-full bg-[#4A3422]/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${Math.min(100, day.rate)}%`,
                      background:
                        day.rate >= 70
                          ? '#2F855A'
                          : day.rate >= 40
                            ? '#9C4D25'
                            : '#D97706',
                    }}
                  />
                </div>

                <div className="w-16 sm:w-20 text-right font-mono tabular-nums text-xs sm:text-sm font-semibold text-[#2B2118] shrink-0">
                  {formatPercentID(day.rate)}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
