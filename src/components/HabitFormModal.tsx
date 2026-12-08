import { useEffect, useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import type { HabitDraftInput } from '../hooks/useHabitSync';
import type {
  Habit,
  HabitFrequency,
} from '../types/habit';
import { inferHabitCategoryFromTitle, isValidTimeHHMM } from '../utils/habitAnalytics';

interface HabitFormModalProps {
  isOpen: boolean;
  editingHabit: Habit | null;
  onSave: (draft: HabitDraftInput, habitId?: string) => Promise<void>;
  onDelete?: (habitId: string) => Promise<void>;
  onClose: () => void;
}

export function HabitFormModal({
  isOpen,
  editingHabit,
  onSave,
  onDelete,
  onClose,
}: HabitFormModalProps) {
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(7);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState('08:00');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingHabit) {
      setTitle(editingHabit.title);
      setFrequency(editingHabit.frequency);
      setTargetDaysPerWeek(editingHabit.targetDaysPerWeek);
      setReminderEnabled(editingHabit.reminderEnabled);
      setReminderTime(editingHabit.reminderTime || '08:00');
    } else {
      setTitle('');
      setFrequency('daily');
      setTargetDaysPerWeek(7);
      setReminderEnabled(true);
      setReminderTime('08:00');
    }
    setErrorMsg(null);
  }, [editingHabit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setErrorMsg('Nama kebiasaan tidak boleh kosong.');
      return;
    }
    if (trimmed.length > 80) {
      setErrorMsg('Nama kebiasaan maksimal 80 karakter.');
      return;
    }
    if (reminderEnabled && !isValidTimeHHMM(reminderTime)) {
      setErrorMsg('Format waktu pengingat harus HH:MM (contoh: 08:00).');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSave(
        {
          title: trimmed,
          category: editingHabit?.category ?? inferHabitCategoryFromTitle(trimmed),
          frequency,
          targetDaysPerWeek,
          reminderTime: reminderEnabled ? reminderTime : '',
          reminderEnabled,
          accentColor: editingHabit?.accentColor ?? 'emerald',
        },
        editingHabit?.id
      );
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan kebiasaan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="habit-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/35 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-lg bg-[#FFFBF4]/95 backdrop-blur-2xl border border-[#4A3422]/[0.1] rounded-[24px] overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#4A3422]/[0.08]">
          <h2
            id="habit-modal-title"
            className="font-display text-base font-bold text-[#2B2118]"
          >
            {editingHabit ? 'Edit Kebiasaan' : 'Tambah Kebiasaan Baru'}
          </h2>
          <button
            type="button"
            aria-label="Tutup formulir kebiasaan"
            onClick={onClose}
            className="p-2 rounded-full text-[#8C7A68] hover:text-[#2B2118] hover:bg-[#4A3422]/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#D13B3B]/10 border border-[#D13B3B]/25 text-xs text-[#A32222]"
            >
              {errorMsg}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="habit-title-input"
              className="block text-xs font-medium text-[#4A3B2D]"
            >
              Nama Kebiasaan
            </label>
            <input
              id="habit-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder="Contoh: Olahraga Pagi 30 Menit"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#4A3422]/[0.12] bg-[#F3E9DA] text-[#2B2118] placeholder:text-[#8C7A68] focus:outline-none focus:ring-2 focus:ring-[#9C4D25]/45"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="habit-frequency-select"
                className="block text-xs font-medium text-[#4A3B2D]"
              >
                Frekuensi Jadwal
              </label>
              <select
                id="habit-frequency-select"
                value={frequency}
                onChange={(e) => {
                  const next = e.target.value as HabitFrequency;
                  setFrequency(next);
                  if (next === 'daily') setTargetDaysPerWeek(7);
                  else if (next === 'weekdays') setTargetDaysPerWeek(5);
                }}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#4A3422]/[0.12] bg-[#F3E9DA] text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-[#9C4D25]/45"
              >
                <option value="daily">Setiap Hari (7 hari)</option>
                <option value="weekdays">Hari Kerja (Senin – Jumat)</option>
                <option value="custom">Target Mingguan Kustom</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="habit-target-days"
                className="block text-xs font-medium text-[#4A3B2D]"
              >
                Target Hari per Minggu
              </label>
              <input
                id="habit-target-days"
                type="number"
                min={1}
                max={7}
                value={targetDaysPerWeek}
                onChange={(e) =>
                  setTargetDaysPerWeek(
                    Math.max(1, Math.min(7, Number(e.target.value) || 1))
                  )
                }
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-[#4A3422]/[0.12] bg-[#F3E9DA] text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-[#9C4D25]/45"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="habit-reminder-time"
              className="block text-xs font-medium text-[#4A3B2D]"
            >
              Waktu Pengingat Harian
            </label>
            <div className="flex items-center gap-2.5">
              <input
                id="habit-reminder-time"
                type="time"
                value={reminderTime}
                disabled={!reminderEnabled}
                onChange={(e) => setReminderTime(e.target.value)}
                className="flex-1 px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-[#4A3422]/[0.12] bg-[#F3E9DA] text-[#2B2118] disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[#9C4D25]/45"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-[#6F5E4E] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#2F855A]"
                />
                <span>Aktif</span>
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-[#4A3422]/[0.08] flex items-center justify-between gap-3">
            {editingHabit && onDelete ? (
              <button
                type="button"
                onClick={async () => {
                  setSubmitting(true);
                  setErrorMsg(null);
                  try {
                    await onDelete(editingHabit.id);
                    onClose();
                  } catch (err) {
                    setErrorMsg(
                      err instanceof Error ? err.message : 'Gagal menghapus kebiasaan.'
                    );
                  } finally {
                    setSubmitting(false);
                  }
                }}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-full text-[#D13B3B] hover:bg-[#D13B3B]/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Kebiasaan</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-full border border-[#4A3422]/[0.12] text-[#4A3B2D] hover:bg-[#F3E9DA] transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold rounded-full bg-[#9C4D25] hover:bg-[#823D1B] text-white disabled:opacity-50 transition-colors"
              >
                {submitting
                  ? 'Menyimpan...'
                  : editingHabit
                    ? 'Simpan Perubahan'
                    : 'Simpan Kebiasaan'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
