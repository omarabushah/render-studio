import type { SupportedLocale } from '@/types';
import { routing } from './routing';

export const locales: SupportedLocale[] = [...routing.locales];
export const defaultLocale = routing.defaultLocale as SupportedLocale;

export const rtlLocales: SupportedLocale[] = ['ar', 'he'];

export function isRTL(locale: SupportedLocale): boolean {
  return rtlLocales.includes(locale);
}
