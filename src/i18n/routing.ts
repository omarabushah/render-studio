import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['en', 'ar', 'he', 'ru'],
  defaultLocale: 'en',
  localePrefix: 'as-needed',
});
