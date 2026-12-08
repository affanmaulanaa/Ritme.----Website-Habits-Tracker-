export type IndonesianGreeting =
  | 'Selamat Pagi'
  | 'Selamat Siang'
  | 'Selamat Sore'
  | 'Selamat Malam';

export interface GreetingUserLike {
  displayName?: string | null;
  email?: string | null;
  providerData?: Array<{
    displayName?: string | null;
    email?: string | null;
  }>;
}

export function getIndonesianDayGreeting(date: Date): IndonesianGreeting {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function getGreetingMotivationalNote(greeting: IndonesianGreeting): string {
  switch (greeting) {
    case 'Selamat Pagi':
      return 'Awali hari dengan langkah kecil yang konsisten.';
    case 'Selamat Siang':
      return 'Pertahankan momentum produktifmu siang ini.';
    case 'Selamat Sore':
      return 'Tuntaskan target harian sebelum hari berakhir.';
    case 'Selamat Malam':
      return 'Waktunya refleksi dan menutup hari dengan tuntas.';
  }
}

export function getUserGreetingName(user: GreetingUserLike | null): string | null {
  if (!user) return null;

  const display = (user.displayName ?? '').trim();
  if (display) return display;

  const providerDisplay = (user.providerData?.[0]?.displayName ?? '').trim();
  if (providerDisplay) return providerDisplay;

  const email = (user.email ?? user.providerData?.[0]?.email ?? '').trim();
  if (email.includes('@')) {
    const localPart = email.split('@')[0]?.trim();
    if (localPart) return localPart;
  }

  return 'Sahabat Ritme';
}

export function getGreetingParts(
  date: Date,
  user: GreetingUserLike | null
): {
  greeting: IndonesianGreeting;
  userName: string | null;
  subtitle: string;
} {
  const greeting = getIndonesianDayGreeting(date);
  return {
    greeting,
    userName: getUserGreetingName(user),
    subtitle: getGreetingMotivationalNote(greeting),
  };
}

export function formatGreetingLine(
  date: Date,
  user: GreetingUserLike | null
): string {
  const { greeting, userName } = getGreetingParts(date, user);
  return userName ? `${greeting}, ${userName}` : greeting;
}

export function formatRealTimeDateAndClock(date: Date): {
  dateLabel: string;
  timeLabel: string;
} {
  const dateLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);

  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');

  return {
    dateLabel,
    timeLabel: `${hh}:${mm}:${ss}`,
  };
}
