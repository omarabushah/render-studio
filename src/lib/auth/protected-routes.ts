import { routing } from '@/i18n/routing';

/** App routes that require an authenticated session (locale-prefixed). */
export const PROTECTED_APP_SEGMENTS = [
  'render-studio',
  'floor-plan',
  'concept-generator',
  'inspiration-hub',
  'checkout',
  'account',
  'my-projects',
] as const;

const localeGroup = routing.locales.join('|');

export const protectedAppRoutePattern = new RegExp(
  `^/(${localeGroup})/(${PROTECTED_APP_SEGMENTS.join('|')})(/|$)`,
);

export function isProtectedAppPath(pathname: string): boolean {
  return protectedAppRoutePattern.test(pathname);
}

export function buildSignInPath(locale: string, callbackPath: string): string {
  const params = new URLSearchParams({ callbackUrl: callbackPath });
  return `/${locale}/sign-in?${params.toString()}`;
}
