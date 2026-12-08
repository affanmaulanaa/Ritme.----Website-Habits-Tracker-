import { useEffect, useState } from 'react';
import { Bell, BellRing, CheckCircle2 } from 'lucide-react';
import type { HabitDraftInput } from '../hooks/useHabitSync';
import type { Habit, UserPreferences } from '../types/habit';

interface RemindersViewProps {
  habits: Habit[];
  preferences: UserPreferences;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestPermission: () => Promise<void>;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  onUpdateHabit: (habitId: string, patch: Partial<HabitDraftInput>) => Promise<void>;
  onTriggerTestReminder: () => void;
}

export function RemindersView({
  habits,
  preferences,
  notificationPermission,
  onRequestPermission,
  onUpdatePreferences,
  onUpdateHabit,
  onTriggerTestReminder,
}: RemindersViewProps) {
  const [summaryTime, setSummaryTime] = useState(preferences.dailySummaryTime);

  useEffect(() => {
    setSummaryTime(preferences.dailySummaryTime);
  }, [preferences.dailySummaryTime]);

  const activeHabits = habits.filter((h) => !h.archived);

  const permissionLabel =
    notificationPermission === 'granted'
      ? 'Diizinkan oleh Browser'
      : notificationPermission === 'denied'
        ? 'Diblokir oleh Browser (gunakan notifikasi dalam aplikasi)'
        : notificationPermission === 'unsupported'
          ? 'Browser tidak mendukung Web Notification API'
          : 'Belum diaktifkan';

  return (
    <div className="space-y-6 w-full">
      {/* Global Web Reminder Card */}
      <section className="ritme-liquid-glass-subtle rounded-[24px] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#2B2118]">
              Notifikasi Pengingat Harian Berbasis Web
            </h2>
            <p className="text-xs text-[#6F5E4E]">
              Status izin browser:{' '}
              <span className="font-medium text-[#2B2118]">{permissionLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={onRequestPermission}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full bg-[#2B2118] text-[#FAF4EA] hover:bg-[#1E1610] transition-colors whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Izinkan Notifikasi Browser</span>
              </button>
            )}
            <button
              type="button"
              onClick={onTriggerTestReminder}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full bg-[#9C4D25] hover:bg-[#823D1B] text-white transition-colors whitespace-nowrap"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Uji Pengingat Sekarang</span>
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-[#4A3422]/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-[#4A3422]/[0.08] bg-[#FFFBF4]/70">
            <div>
              <div className="text-sm font-medium text-[#2B2118]">
                Aktifkan Pengingat Harian
              </div>
              <div className="text-xs text-[#6F5E4E] mt-0.5">
                Tampilkan alert otomatis saat jadwal kebiasaan tiba
              </div>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input
                type="checkbox"
                aria-label="Aktifkan pengingat harian"
                checked={preferences.notificationsEnabled}
                onChange={(e) =>
                  onUpdatePreferences({ notificationsEnabled: e.target.checked })
                }
                className="w-4 h-4 rounded accent-[#2F855A] cursor-pointer"
              />
              <span className="text-xs font-medium text-[#2B2118]">
                {preferences.notificationsEnabled ? 'Aktif' : 'Nonaktif'}
              </span>
            </label>
          </div>

          <div className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-[#4A3422]/[0.08] bg-[#FFFBF4]/70">
            <div>
              <label
                htmlFor="daily-summary-time"
                className="block text-sm font-medium text-[#2B2118]"
              >
                Ringkasan Harian
              </label>
              <div className="text-xs text-[#6F5E4E] mt-0.5">
                Waktu evaluasi kebiasaan yang belum selesai
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                id="daily-summary-time"
                type="time"
                value={summaryTime}
                onChange={(e) => {
                  const val = e.target.value;
                  setSummaryTime(val);
                  if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(val)) {
                    onUpdatePreferences({ dailySummaryTime: val });
                  }
                }}
                className="px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-[#4A3422]/[0.12] bg-[#FFFBF4] text-[#2B2118]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Per-Habit Reminder Schedule List */}
      <section className="ritme-liquid-glass-subtle rounded-[24px] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#4A3422]/[0.08] flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-[#2B2118]">
              Jadwal Pengingat per Kebiasaan
            </h3>
            <p className="text-xs text-[#6F5E4E] mt-0.5">
              Atur jam pengingat spesifik agar konsistensi harian tetap terjaga
            </p>
          </div>
          {notificationPermission === 'granted' && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#2F855A] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Web Push Lokal Siap</span>
            </span>
          )}
        </div>

        {activeHabits.length === 0 ? (
          <p className="px-6 py-10 text-xs text-[#6F5E4E] text-center">
            Belum ada kebiasaan aktif untuk dijadwalkan pengingatnya.
          </p>
        ) : (
          <ul className="divide-y divide-[#4A3422]/[0.06]">
            {activeHabits.map((habit) => (
              <li
                key={habit.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#2B2118] truncate">
                    {habit.title}
                  </div>
                  <div className="text-xs text-[#6F5E4E] mt-0.5">
                    {habit.frequency === 'weekdays' ? 'Senin – Jumat' : 'Setiap Hari'}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <input
                    type="time"
                    aria-label={`Jam pengingat untuk ${habit.title}`}
                    value={habit.reminderTime || '08:00'}
                    onChange={(e) =>
                      onUpdateHabit(habit.id, {
                        reminderTime: e.target.value,
                        reminderEnabled: true,
                      })
                    }
                    className="px-3 py-1.5 text-xs font-mono tabular-nums rounded-xl border border-[#4A3422]/[0.12] bg-[#FFFBF4]/90 text-[#2B2118]"
                  />

                  <button
                    type="button"
                    aria-pressed={habit.reminderEnabled}
                    aria-label={`${habit.reminderEnabled ? 'Nonaktifkan' : 'Aktifkan'} pengingat ${habit.title}`}
                    onClick={() =>
                      onUpdateHabit(habit.id, {
                        reminderEnabled: !habit.reminderEnabled,
                        reminderTime: habit.reminderTime || '08:00',
                      })
                    }
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-colors whitespace-nowrap ${
                      habit.reminderEnabled
                        ? 'bg-[#2F855A] border-[#2F855A] text-white'
                        : 'border-[#4A3422]/[0.12] bg-[#FFFBF4]/90 text-[#6F5E4E] hover:bg-[#FFFBF4]'
                    }`}
                  >
                    {habit.reminderEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
