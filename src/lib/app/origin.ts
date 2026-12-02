import { routing } from '@/i18n/routing';

export function getAppOrigin(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return 'http://localhost:3000';
}

/** Path prefix for locale-aware URLs (next-intl `as-needed` — default locale has no prefix). */
export function localePathPrefix(locale: string): string {
  if (locale === routing.defaultLocale) {
    return '';
  }
  return `/${locale}`;
}
