import { syncAuthEnvAliases } from '@/lib/auth/auth-env';
import { withAuth } from 'next-auth/middleware';
import createIntlMiddleware from 'next-intl/middleware';
import { routing } from '@/i18n/routing';
import { isProtectedAppPath } from '@/lib/auth/protected-routes';

syncAuthEnvAliases();

const intlMiddleware = createIntlMiddleware(routing);

export default withAuth(
  function middleware(req) {
    return intlMiddleware(req);
  },
  {
    callbacks: {
      authorized: ({ token, req }) => {
        const { pathname } = req.nextUrl;

        if (
          pathname.startsWith('/api/webhook') ||
          pathname.startsWith('/api/auth')
        ) {
          return true;
        }

        if (pathname.startsWith('/api/')) {
          return Boolean(token?.sub);
        }

        if (!isProtectedAppPath(pathname)) {
          return true;
        }

        return Boolean(token?.sub);
      },
    },
  },
);

export const config = {
  matcher: [
    '/',
    '/(en|he|ar|ru)/:path*',
    '/((?!api|_next|_vercel|.*\\..*).*)',
  ],
};
