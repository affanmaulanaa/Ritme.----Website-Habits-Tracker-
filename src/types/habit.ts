export const HABIT_CATEGORIES = [
  'Kesehatan',
  'Fokus',
  'Pembelajaran',
  'Kebugaran',
  'Mindfulness',
  'Produktivitas',
] as const;

export type HabitCategory = (typeof HABIT_CATEGORIES)[number];

export type HabitFrequency = 'daily' | 'weekdays' | 'custom';

export const HABIT_ACCENT_COLORS = [
  'emerald',
  'sky',
  'amber',
  'rose',
  'indigo',
] as const;

export type HabitAccentColor = (typeof HABIT_ACCENT_COLORS)[number];

export const DASHBOARD_WIDGET_IDS = [
  'trend_chart',
  'today_habits',
  'weekly_progress',
  'monthly_progress',
  'category_breakdown',
  'consistency_matrix',
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

export type ThemeMode = 'dark' | 'light';

export interface Habit {
  id: string;
  ownerId: string;
  title: string;
  category: HabitCategory;
  frequency: HabitFrequency;
  targetDaysPerWeek: number;
  weight?: number;
  reminderTime: string; // HH:MM or ''
  reminderEnabled: boolean;
  accentColor: HabitAccentColor;
  archived: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface HabitLog {
  id: string; // `${habitId}_${date}`
  ownerId: string;
  habitId: string;
  date: string; // YYYY-MM-DD
  completed: boolean;
  note?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserPreferences {
  theme: ThemeMode;
  notificationsEnabled: boolean;
  dailySummaryTime: string; // HH:MM
  dashboardWidgets: DashboardWidgetId[];
}

export interface TrendPoint {
  key: string;
  label: string;
  sublabel: string;
  rate: number; // 0..100 with 1 decimal precision
  completed: number;
  target: number;
  delta: number; // percentage point change vs previous point
}

export interface DashboardKPIs {
  todayCompleted: number;
  todayTotal: number;
  todayRate: number;
  weeklyRate: number;
  weeklyDelta: number;
  monthlyRate: number;
  monthlyDelta: number;
  bestActiveStreak: number;
  totalActiveHabits: number;
}

export interface HabitPerformance {
  habit: Habit;
  weight: number;
  weeklyCompleted: number;
  weeklyTarget: number;
  weeklyRate: number;
  monthlyRate: number;
  currentStreak: number;
  bestStreak: number;
  trendDelta: number;
  trendDirection: 'up' | 'down' | 'flat';
}

export interface WeekdayStat {
  dayIndex: number; // 1=Senin .. 6=Sabtu, 0=Minggu
  dayName: string;
  shortName: string;
  rate: number;
  completedCount: number;
  totalCount: number;
}

export interface CategoryStat {
  category: HabitCategory;
  habitCount: number;
  rate30Days: number;
  completed30Days: number;
}

export interface HeatmapCell {
  date: string;
  rate: number;
  completed: number;
  total: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface ActiveReminderAlert {
  key: string;
  title: string;
  body: string;
  time: string;
  habitId?: string;
}

export type NavTab = 'dashboard' | 'analytics' | 'reminders';


