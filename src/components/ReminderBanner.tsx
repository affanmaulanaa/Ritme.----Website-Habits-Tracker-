import { BellRing, Check, X } from 'lucide-react';
import type { ActiveReminderAlert } from '../types/habit';

interface ReminderBannerProps {
  alerts: ActiveReminderAlert[];
  onDismiss: (key: string) => void;
  onCompleteHabit: (habitId: string, key: string) => void;
}

export function ReminderBanner({
  alerts,
  onDismiss,
  onCompleteHabit,
}: ReminderBannerProps) {
  if (alerts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-24 inset-x-4 sm:inset-x-auto sm:right-6 z-40 flex flex-col gap-2.5 sm:max-w-sm sm:w-full"
    >
      {alerts.map((alert) => (
        <div
          key={alert.key}
          role="status"
          className="ritme-liquid-glass rounded-[22px] p-4 flex items-start gap-3"
        >
          <div className="p-2 rounded-xl bg-[#9C4D25]/12 text-[#9C4D25] shrink-0">
            <BellRing className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#2B2118] truncate">
                {alert.title}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-[#8C7A68] shrink-0">
                {alert.time}
              </span>
            </div>
            <p className="text-xs text-[#5C4C3D] leading-relaxed">
              {alert.body}
            </p>
            <div className="pt-1.5 flex items-center gap-2">
              {alert.habitId && (
                <button
                  type="button"
                  onClick={() => onCompleteHabit(alert.habitId!, alert.key)}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-full bg-[#2F855A] hover:bg-[#256D49] text-white transition-colors"
                >
                  <Check className="w-3 h-3" />
                  <span>Tandai Selesai</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(alert.key)}
                className="px-3 py-1 text-xs font-medium rounded-full text-[#5C4C3D] hover:bg-[#4A3422]/[0.06] transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label={`Tutup pengingat ${alert.title}`}
            onClick={() => onDismiss(alert.key)}
            className="p-1 text-[#8C7A68] hover:text-[#2B2118]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
