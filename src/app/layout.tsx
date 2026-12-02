import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { AppLayout } from '@/components/layout/AppLayout';
import { Providers } from '@/components/providers/Providers';
import type { SupportedLocale } from '@/types';
import { isRTL } from '@/i18n/config';
import './globals.css';

const geistSans = Geist({
  variable: '--font-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: {
    template: '%s | RenderX AI',
    default: 'RenderX AI — Architectural Design Platform',
  },
  description:
    'AI-powered architectural rendering, floor plans, and design concepts. Transform your ideas into stunning visuals instantly.',
  keywords: ['architectural rendering', 'AI design', 'floor plan', 'interior design', 'render'],
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = (await getLocale()) as SupportedLocale;
  const messages = await getMessages();
  const dir = isRTL(locale) ? 'rtl' : 'ltr';

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${geistSans.variable} ${geistMono.variable} dark antialiased h-full`}
    >
      <body className="min-h-full">
        <NextIntlClientProvider key={locale} messages={messages} locale={locale}>
          <Providers>
            <AppLayout>{children}</AppLayout>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
