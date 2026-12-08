import { useCallback, useEffect, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  DASHBOARD_WIDGET_IDS,
  type DashboardWidgetId,
  type Habit,
  type HabitAccentColor,
  type HabitCategory,
  type HabitFrequency,
  type HabitLog,
  type UserPreferences,
} from '../types/habit';
import {
  getGoogleAuthErrorGuidance,
  resolveSafeUserProfileFields,
} from '../utils/authHelpers';
import { isValidTimeHHMM, sanitizeHabitTitle } from '../utils/habitAnalytics';
import { DEFAULT_USER_PREFERENCES } from '../utils/seedData';

const LS_HABITS_KEY = 'ritme_habits_v2';
const LS_LOGS_KEY = 'ritme_logs_v2';
const LS_PREFS_KEY = 'ritme_prefs_v2';

function timestampToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val) {
    return (val as Timestamp).toMillis();
  }
  if (typeof val === 'number') return val;
  return Date.now();
}

function loadLocalState(): {
  habits: Habit[];
  logs: HabitLog[];
  preferences: UserPreferences;
} {
  try {
    const rawHabits = localStorage.getItem(LS_HABITS_KEY);
    const rawLogs = localStorage.getItem(LS_LOGS_KEY);
    const rawPrefs = localStorage.getItem(LS_PREFS_KEY);

    const parsedPrefs: UserPreferences = rawPrefs
      ? { ...DEFAULT_USER_PREFERENCES, ...JSON.parse(rawPrefs) }
      : DEFAULT_USER_PREFERENCES;

    if (!rawHabits || !rawLogs) {
      localStorage.setItem(LS_HABITS_KEY, JSON.stringify([]));
      localStorage.setItem(LS_LOGS_KEY, JSON.stringify([]));
      localStorage.setItem(LS_PREFS_KEY, JSON.stringify(parsedPrefs));
      return { habits: [], logs: [], preferences: parsedPrefs };
    }

    return {
      habits: JSON.parse(rawHabits) as Habit[],
      logs: JSON.parse(rawLogs) as HabitLog[],
      preferences: parsedPrefs,
    };
  } catch {
    return {
      habits: [],
      logs: [],
      preferences: DEFAULT_USER_PREFERENCES,
    };
  }
}

function sanitizeWidgets(widgets: unknown): DashboardWidgetId[] {
  if (!Array.isArray(widgets)) return DEFAULT_USER_PREFERENCES.dashboardWidgets;
  const valid = widgets.filter((w): w is DashboardWidgetId =>
    (DASHBOARD_WIDGET_IDS as readonly string[]).includes(String(w))
  );
  const unique = Array.from(new Set(valid)).slice(0, 8);
  return unique.length > 0 ? unique : DEFAULT_USER_PREFERENCES.dashboardWidgets;
}

export interface HabitDraftInput {
  title: string;
  category: HabitCategory;
  frequency: HabitFrequency;
  targetDaysPerWeek: number;
  reminderTime: string;
  reminderEnabled: boolean;
  accentColor: HabitAccentColor;
  initialCheckedDateISO?: string;
}

export function useHabitSync() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [suggestNewTabForAuth, setSuggestNewTabForAuth] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const [localState, setLocalState] = useState(() => loadLocalState());
  const [cloudHabits, setCloudHabits] = useState<Habit[]>([]);
  const [cloudLogs, setCloudLogs] = useState<HabitLog[]>([]);
  const [cloudPrefs, setCloudPrefs] = useState<UserPreferences>(localState.preferences);
  const [cloudProfileReady, setCloudProfileReady] = useState(false);
  const [cloudHabitsLoaded, setCloudHabitsLoaded] = useState(false);
  const autoMigratedUidsRef = useRef<Set<string>>(new Set());
  const pendingLogCreatesRef = useRef<Map<string, Promise<void>>>(new Map());

  const isCloudMode = Boolean(authReady && user);
  const habits = isCloudMode ? cloudHabits : localState.habits;
  const logs = isCloudMode ? cloudLogs : localState.logs;
  const preferences = isCloudMode ? cloudPrefs : localState.preferences;

  // Ensure unified cream theme (never apply dark class)
  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  // Process any fallback Google redirect sign-in result on mount
  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const guidance = getGoogleAuthErrorGuidance(err, { inIframe, hostname });
      if (!guidance.ignore && guidance.message) {
        setAuthError(guidance.message);
        setSuggestNewTabForAuth(guidance.suggestNewTab);
      }
    });
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAuthError(null);
        setSuggestNewTabForAuth(false);
        setCloudHabitsLoaded(false);
      } else {
        setCloudProfileReady(false);
        setCloudHabitsLoaded(false);
        setCloudHabits([]);
        setCloudLogs([]);
      }
    });
    return unsubscribe;
  }, []);

  // Ensure user profile doc exists in Firestore when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    const uid = user.uid;
    const userRef = doc(db, 'users', uid);

    async function ensureUserProfile() {
      setSyncing(true);
      try {
        const snap = await getDoc(userRef);
        const { displayName, email, photoURL } = resolveSafeUserProfileFields(user!);

        if (!snap.exists()) {
          const initialPrefs = loadLocalState().preferences;
          const safeTheme = initialPrefs.theme === 'dark' ? 'dark' : 'light';
          const payload: Record<string, unknown> = {
            uid,
            displayName,
            email,
            theme: safeTheme,
            notificationsEnabled: Boolean(initialPrefs.notificationsEnabled),
            dailySummaryTime: isValidTimeHHMM(initialPrefs.dailySummaryTime)
              ? initialPrefs.dailySummaryTime
              : '20:00',
            dashboardWidgets: sanitizeWidgets(initialPrefs.dashboardWidgets),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (photoURL) {
            payload.photoURL = photoURL;
          }
          await setDoc(userRef, payload);
        } else {
          const data = snap.data();
          if (
            data.displayName !== displayName ||
            data.email !== email ||
            (photoURL && data.photoURL !== photoURL)
          ) {
            const updatePayload: Record<string, unknown> = {
              displayName,
              email,
              updatedAt: serverTimestamp(),
            };
            if (photoURL) updatePayload.photoURL = photoURL;
            await updateDoc(userRef, updatePayload);
          }
        }
        if (!cancelled) {
          setCloudProfileReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            'Berhasil masuk Google, namun sinkronisasi profil cloud gagal. Coba muat ulang halaman.'
          );
        }
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      } finally {
        if (!cancelled) setSyncing(false);
      }
    }

    ensureUserProfile().catch(() => {
      // Structured Firestore error already logged via handleFirestoreError
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time Firestore listeners (User Profile, Habits, HabitLogs)
  useEffect(() => {
    if (!authReady || !user || !cloudProfileReady) return;
    const uid = user.uid;

    const userDocRef = doc(db, 'users', uid);
    const unsubProfile = onSnapshot(
      userDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        setCloudPrefs({
          theme: data.theme === 'light' ? 'light' : 'dark',
          notificationsEnabled: Boolean(data.notificationsEnabled),
          dailySummaryTime: isValidTimeHHMM(String(data.dailySummaryTime))
            ? String(data.dailySummaryTime)
            : '20:00',
          dashboardWidgets: sanitizeWidgets(data.dashboardWidgets),
        });
        setLastSyncedAt(Date.now());
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const habitsPath = `users/${uid}/habits`;
    const habitsQuery = query(
      collection(db, habitsPath),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubHabits = onSnapshot(
      habitsQuery,
      (snapshot) => {
        const list: Habit[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            ownerId: String(data.ownerId || uid),
            title: String(data.title || ''),
            category: data.category as HabitCategory,
            frequency: data.frequency as HabitFrequency,
            targetDaysPerWeek: Number(data.targetDaysPerWeek || 7),
            reminderTime: String(data.reminderTime || ''),
            reminderEnabled: Boolean(data.reminderEnabled),
            accentColor: data.accentColor as HabitAccentColor,
            archived: Boolean(data.archived),
            createdAtMs: timestampToMs(data.createdAt),
            updatedAtMs: timestampToMs(data.updatedAt),
          };
        });
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setCloudHabits(list);
        setCloudHabitsLoaded(true);
        setLastSyncedAt(Date.now());
      },
      (err) => {
        setCloudHabitsLoaded(true);
        handleFirestoreError(err, OperationType.LIST, habitsPath);
      }
    );

    const logsPath = `users/${uid}/habitLogs`;
    const logsQuery = query(
      collection(db, logsPath),
      where('ownerId', '==', uid),
      limit(1500)
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snapshot) => {
        const list: HabitLog[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            ownerId: String(data.ownerId || uid),
            habitId: String(data.habitId || ''),
            date: String(data.date || ''),
            completed: Boolean(data.completed),
            note: typeof data.note === 'string' ? data.note : undefined,
            createdAtMs: timestampToMs(data.createdAt),
            updatedAtMs: timestampToMs(data.updatedAt),
          };
        });
        setCloudLogs(list);
        setLastSyncedAt(Date.now());
      },
      (err) => handleFirestoreError(err, OperationType.LIST, logsPath)
    );

    return () => {
      unsubProfile();
      unsubHabits();
      unsubLogs();
    };
  }, [authReady, user, cloudProfileReady]);

  const persistLocal = useCallback(
    (nextHabits: Habit[], nextLogs: HabitLog[], nextPrefs: UserPreferences) => {
      setLocalState({ habits: nextHabits, logs: nextLogs, preferences: nextPrefs });
      try {
        localStorage.setItem(LS_HABITS_KEY, JSON.stringify(nextHabits));
        localStorage.setItem(LS_LOGS_KEY, JSON.stringify(nextLogs));
        localStorage.setItem(LS_PREFS_KEY, JSON.stringify(nextPrefs));
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    setSuggestNewTabForAuth(false);
    try {
      await setPersistence(auth, browserLocalPersistence).catch(() => {
        // Fallback to default persistence when blocked
      });
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const guidance = getGoogleAuthErrorGuidance(err, { inIframe, hostname });

      if (guidance.shouldTryRedirect) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const redirectGuidance = getGoogleAuthErrorGuidance(redirectErr, {
            inIframe,
            hostname,
          });
          if (!redirectGuidance.ignore && redirectGuidance.message) {
            setAuthError(redirectGuidance.message);
            setSuggestNewTabForAuth(redirectGuidance.suggestNewTab);
          }
        }
      } else if (!guidance.ignore && guidance.message) {
        setAuthError(guidance.message);
        setSuggestNewTabForAuth(guidance.suggestNewTab);
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    setSuggestNewTabForAuth(false);
    try {
      await signOut(auth);
    } catch {
      setAuthError('Gagal keluar dari akun.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const updatePreferences = useCallback(
    async (partial: Partial<UserPreferences>) => {
      const nextPrefs: UserPreferences = {
        theme: partial.theme ?? preferences.theme,
        notificationsEnabled:
          partial.notificationsEnabled ?? preferences.notificationsEnabled,
        dailySummaryTime:
          partial.dailySummaryTime && isValidTimeHHMM(partial.dailySummaryTime)
            ? partial.dailySummaryTime
            : preferences.dailySummaryTime,
        dashboardWidgets: sanitizeWidgets(
          partial.dashboardWidgets ?? preferences.dashboardWidgets
        ),
      };

      if (isCloudMode && user) {
        setCloudPrefs(nextPrefs);
        const path = `users/${user.uid}`;
        try {
          await updateDoc(doc(db, path), {
            theme: nextPrefs.theme,
            notificationsEnabled: nextPrefs.notificationsEnabled,
            dailySummaryTime: nextPrefs.dailySummaryTime,
            dashboardWidgets: nextPrefs.dashboardWidgets,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        persistLocal(localState.habits, localState.logs, nextPrefs);
      }
    },
    [isCloudMode, localState.habits, localState.logs, persistLocal, preferences, user]
  );

  const createHabit = useCallback(
    async (input: HabitDraftInput): Promise<Habit> => {
      const title = sanitizeHabitTitle(input.title);
      if (!title) throw new Error('Nama kebiasaan wajib diisi.');
      const targetDays = Math.max(1, Math.min(7, Math.round(input.targetDaysPerWeek)));
      const reminderTime = isValidTimeHHMM(input.reminderTime)
        ? input.reminderTime
        : '';
      const id = `habit_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const checkedDate = input.initialCheckedDateISO;
      const nowMs = Date.now();
      const newHabit: Habit = {
        id,
        ownerId: isCloudMode && user ? user.uid : 'demo',
        title,
        category: input.category,
        frequency: input.frequency,
        targetDaysPerWeek: targetDays,
        reminderTime,
        reminderEnabled: Boolean(input.reminderEnabled && reminderTime),
        accentColor: input.accentColor,
        archived: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };

      if (isCloudMode && user) {
        const uid = user.uid;
        const path = `users/${uid}/habits/${id}`;
        const prevHabits = cloudHabits;
        const prevLogs = cloudLogs;
        setCloudHabits((curr) => [...curr, newHabit]);
        if (checkedDate) {
          const logId = `${id}_${checkedDate}`;
          setCloudLogs((curr) => [
            ...curr,
            {
              id: logId,
              ownerId: uid,
              habitId: id,
              date: checkedDate,
              completed: true,
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
            },
          ]);
        }

        try {
          await setDoc(doc(db, path), {
            id,
            ownerId: uid,
            title,
            category: input.category,
            frequency: input.frequency,
            targetDaysPerWeek: targetDays,
            reminderTime,
            reminderEnabled: Boolean(input.reminderEnabled && reminderTime),
            accentColor: input.accentColor,
            archived: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (checkedDate) {
            const logId = `${id}_${checkedDate}`;
            const createLogPromise = setDoc(doc(db, `users/${uid}/habitLogs/${logId}`), {
              id: logId,
              ownerId: uid,
              habitId: id,
              date: checkedDate,
              completed: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).finally(() => {
              pendingLogCreatesRef.current.delete(logId);
            });
            pendingLogCreatesRef.current.set(logId, createLogPromise);
            await createLogPromise;
          }
        } catch (err) {
          setCloudHabits(prevHabits);
          setCloudLogs(prevLogs);
          handleFirestoreError(err, OperationType.CREATE, path);
        }
        return newHabit;
      } else {
        const nextLogs = checkedDate
          ? [
              ...localState.logs,
              {
                id: `${id}_${checkedDate}`,
                ownerId: 'demo',
                habitId: id,
                date: checkedDate,
                completed: true,
                createdAtMs: nowMs,
                updatedAtMs: nowMs,
              },
            ]
          : localState.logs;
        persistLocal([...localState.habits, newHabit], nextLogs, localState.preferences);
        return newHabit;
      }
    },
    [cloudHabits, cloudLogs, isCloudMode, localState, persistLocal, user]
  );

  const updateHabit = useCallback(
    async (habitId: string, patch: Partial<HabitDraftInput> & { archived?: boolean }) => {
      const existing = habits.find((h) => h.id === habitId);
      if (!existing) return;

      const title =
        patch.title !== undefined ? sanitizeHabitTitle(patch.title) : existing.title;
      if (!title) throw new Error('Nama kebiasaan tidak boleh kosong.');

      const targetDaysPerWeek =
        patch.targetDaysPerWeek !== undefined
          ? Math.max(1, Math.min(7, Math.round(patch.targetDaysPerWeek)))
          : existing.targetDaysPerWeek;

      const reminderTime =
        patch.reminderTime !== undefined
          ? isValidTimeHHMM(patch.reminderTime) || patch.reminderTime === ''
            ? patch.reminderTime
            : existing.reminderTime
          : existing.reminderTime;

      const nextValues = {
        title,
        category: patch.category ?? existing.category,
        frequency: patch.frequency ?? existing.frequency,
        targetDaysPerWeek,
        reminderTime,
        reminderEnabled:
          patch.reminderEnabled !== undefined
            ? Boolean(patch.reminderEnabled && reminderTime)
            : existing.reminderEnabled,
        accentColor: patch.accentColor ?? existing.accentColor,
        archived: patch.archived ?? existing.archived,
      };

      if (isCloudMode && user) {
        const path = `users/${user.uid}/habits/${habitId}`;
        const prevHabits = cloudHabits;
        setCloudHabits((curr) =>
          curr.map((h) =>
            h.id === habitId ? { ...h, ...nextValues, updatedAtMs: Date.now() } : h
          )
        );
        try {
          await updateDoc(doc(db, path), {
            ...nextValues,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          setCloudHabits(prevHabits);
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        const nextHabits = localState.habits.map((h) =>
          h.id === habitId ? { ...h, ...nextValues, updatedAtMs: Date.now() } : h
        );
        persistLocal(nextHabits, localState.logs, localState.preferences);
      }
    },
    [cloudHabits, habits, isCloudMode, localState, persistLocal, user]
  );

  const deleteHabit = useCallback(
    async (habitId: string) => {
      if (isCloudMode && user) {
        const uid = user.uid;
        const path = `users/${uid}/habits/${habitId}`;
        const matchingLogs = cloudLogs.filter((l) => l.habitId === habitId);
        setCloudHabits((prev) => prev.filter((h) => h.id !== habitId));
        setCloudLogs((prev) => prev.filter((l) => l.habitId !== habitId));
        try {
          if (matchingLogs.length === 0) {
            await deleteDoc(doc(db, path));
          } else {
            const batch = writeBatch(db);
            batch.delete(doc(db, path));
            for (const l of matchingLogs.slice(0, 450)) {
              batch.delete(doc(db, `users/${uid}/habitLogs/${l.id}`));
            }
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        const nextHabits = localState.habits.filter((h) => h.id !== habitId);
        const nextLogs = localState.logs.filter((l) => l.habitId !== habitId);
        persistLocal(nextHabits, nextLogs, localState.preferences);
      }
    },
    [cloudLogs, isCloudMode, localState.habits, localState.logs, localState.preferences, persistLocal, user]
  );

  const toggleHabitLog = useCallback(
    async (habitId: string, dateISO: string, forceState?: boolean) => {
      const logId = `${habitId}_${dateISO}`;
      const existing = logs.find((l) => l.id === logId);
      const nextCompleted =
        forceState !== undefined ? forceState : !(existing?.completed === true);

      if (isCloudMode && user) {
        const uid = user.uid;
        const path = `users/${uid}/habitLogs/${logId}`;
        const prevLogs = cloudLogs;
        const nowMs = Date.now();
        setCloudLogs((curr) => {
          const found = curr.some((l) => l.id === logId);
          if (found) {
            return curr.map((l) =>
              l.id === logId ? { ...l, completed: nextCompleted, updatedAtMs: nowMs } : l
            );
          }
          return [
            ...curr,
            {
              id: logId,
              ownerId: uid,
              habitId,
              date: dateISO,
              completed: nextCompleted,
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
            },
          ];
        });
        try {
          const pendingCreate = pendingLogCreatesRef.current.get(logId);
          if (pendingCreate) {
            await pendingCreate;
          }
          if (existing || pendingCreate) {
            await updateDoc(doc(db, path), {
              completed: nextCompleted,
              updatedAt: serverTimestamp(),
            });
          } else {
            const createPromise = setDoc(doc(db, path), {
              id: logId,
              ownerId: uid,
              habitId,
              date: dateISO,
              completed: nextCompleted,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).finally(() => {
              pendingLogCreatesRef.current.delete(logId);
            });
            pendingLogCreatesRef.current.set(logId, createPromise);
            await createPromise;
          }
        } catch (err) {
          setCloudLogs(prevLogs);
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      } else {
        const nowMs = Date.now();
        let nextLogs: HabitLog[];
        if (existing) {
          nextLogs = localState.logs.map((l) =>
            l.id === logId
              ? { ...l, completed: nextCompleted, updatedAtMs: nowMs }
              : l
          );
        } else {
          nextLogs = [
            ...localState.logs,
            {
              id: logId,
              ownerId: 'demo',
              habitId,
              date: dateISO,
              completed: nextCompleted,
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
            },
          ];
        }
        persistLocal(localState.habits, nextLogs, localState.preferences);
      }
    },
    [cloudLogs, isCloudMode, localState, logs, persistLocal, user]
  );

  const importLocalToCloud = useCallback(async () => {
    if (!isCloudMode || !user) return;
    setSyncing(true);
    const uid = user.uid;
    try {
      const batch = writeBatch(db);
      const localHabits = localState.habits.slice(0, 10);
      for (const h of localHabits) {
        const habitRef = doc(db, `users/${uid}/habits/${h.id}`);
        batch.set(habitRef, {
          id: h.id,
          ownerId: uid,
          title: sanitizeHabitTitle(h.title) || 'Kebiasaan',
          category: h.category,
          frequency: h.frequency,
          targetDaysPerWeek: Math.max(1, Math.min(7, h.targetDaysPerWeek)),
          reminderTime: isValidTimeHHMM(h.reminderTime) ? h.reminderTime : '',
          reminderEnabled: Boolean(h.reminderEnabled && h.reminderTime),
          accentColor: h.accentColor,
          archived: Boolean(h.archived),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      // Write recent 14 days of logs in a second batch
      const validHabitIds = new Set(localHabits.map((h) => h.id));
      const recentLogs = localState.logs
        .filter((l) => validHabitIds.has(l.habitId) && l.completed)
        .slice(-150);

      if (recentLogs.length > 0) {
        const logBatch = writeBatch(db);
        for (const l of recentLogs) {
          const logRef = doc(db, `users/${uid}/habitLogs/${l.id}`);
          logBatch.set(logRef, {
            id: l.id,
            ownerId: uid,
            habitId: l.habitId,
            date: l.date,
            completed: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await logBatch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/habits`);
    } finally {
      setSyncing(false);
    }
  }, [isCloudMode, localState, user]);

  // Auto-migrate local habits once when signing in to a fresh empty cloud account
  useEffect(() => {
    if (!authReady || !user || !cloudProfileReady || !cloudHabitsLoaded) return;
    if (autoMigratedUidsRef.current.has(user.uid)) return;
    if (cloudHabits.length > 0) {
      autoMigratedUidsRef.current.add(user.uid);
      return;
    }
    if (localState.habits.length > 0) {
      autoMigratedUidsRef.current.add(user.uid);
      importLocalToCloud().catch(() => {
        // Error surfaced by handleFirestoreError
      });
    }
  }, [authReady, cloudHabits.length, cloudHabitsLoaded, cloudProfileReady, importLocalToCloud, localState.habits.length, user]);

  return {
    user,
    authReady,
    authLoading,
    authError,
    suggestNewTabForAuth,
    isCloudMode,
    syncing,
    lastSyncedAt,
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
    importLocalToCloud,
  };
}
