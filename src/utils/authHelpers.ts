export interface AuthErrorGuidance {
  message: string;
  shouldTryRedirect: boolean;
  suggestNewTab: boolean;
  ignore: boolean;
}

export function extractAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const raw = (err as { code?: unknown }).code;
    if (typeof raw === 'string') return raw;
  }
  if (err instanceof Error) {
    const match = err.message.match(/\((auth\/[a-z0-9-]+)\)/i);
    if (match) return match[1];
  }
  return '';
}

export function getGoogleAuthErrorGuidance(
  err: unknown,
  options: { inIframe: boolean; hostname: string }
): AuthErrorGuidance {
  const code = extractAuthErrorCode(err);

  if (code === 'auth/popup-closed-by-user') {
    return {
      message: '',
      shouldTryRedirect: false,
      suggestNewTab: false,
      ignore: true,
    };
  }

  if (code === 'auth/cancelled-popup-request') {
    return {
      message: '',
      shouldTryRedirect: false,
      suggestNewTab: false,
      ignore: true,
    };
  }

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    if (!options.inIframe) {
      return {
        message: 'Mengalihkan ke halaman login Google...',
        shouldTryRedirect: true,
        suggestNewTab: false,
        ignore: false,
      };
    }
    return {
      message:
        'Popup login Google diblokir oleh browser atau frame pratinjau. Izinkan popup atau buka aplikasi di tab baru untuk masuk.',
      shouldTryRedirect: false,
      suggestNewTab: true,
      ignore: false,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      message: `Domain "${options.hostname || 'saat ini'}" belum diizinkan untuk login Google pada Firebase Auth.`,
      shouldTryRedirect: false,
      suggestNewTab: false,
      ignore: false,
    };
  }

  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        'Metode login Google belum diaktifkan pada proyek Firebase Authentication ini.',
      shouldTryRedirect: false,
      suggestNewTab: false,
      ignore: false,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      message:
        'Gagal terhubung ke server login Google. Periksa koneksi internet Anda lalu coba lagi.',
      shouldTryRedirect: false,
      suggestNewTab: false,
      ignore: false,
    };
  }

  return {
    message: options.inIframe
      ? 'Login Google gagal diproses. Pastikan popup diizinkan atau coba buka aplikasi di tab baru.'
      : 'Login Google gagal. Pastikan popup browser tidak diblokir lalu coba lagi.',
    shouldTryRedirect: false,
    suggestNewTab: options.inIframe,
    ignore: false,
  };
}

export function resolveSafeUserProfileFields(user: {
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
  providerData?: Array<{
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  }>;
}): {
  displayName: string;
  email: string;
  photoURL: string;
} {
  const provider = user.providerData?.[0];
  const rawEmail = (user.email || provider?.email || 'user@example.com').trim();
  const fallbackNameFromEmail = rawEmail.includes('@')
    ? rawEmail.split('@')[0]?.trim()
    : '';
  const rawName = (
    user.displayName ||
    provider?.displayName ||
    fallbackNameFromEmail ||
    'Pengguna Ritme'
  ).trim();
  const rawPhoto = (user.photoURL || provider?.photoURL || '').trim();

  return {
    displayName: (rawName || 'Pengguna Ritme').slice(0, 100),
    email: (rawEmail || 'user@example.com').slice(0, 160),
    photoURL: rawPhoto.slice(0, 500),
  };
}
