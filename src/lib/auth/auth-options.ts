import type { NextAuthOptions } from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import type { Adapter } from 'next-auth/adapters';
import GoogleProvider from 'next-auth/providers/google';
import GitHubProvider from 'next-auth/providers/github';
import CredentialsProvider from 'next-auth/providers/credentials';
import { prisma } from '@/lib/prisma';
import { routing } from '@/i18n/routing';
import type { AppRole } from '@/lib/auth/rbac';
import { getAuthSecret, syncAuthEnvAliases } from '@/lib/auth/auth-env';

syncAuthEnvAliases();

function buildProviders(): NextAuthOptions['providers'] {
  const providers: NextAuthOptions['providers'] = [];

  if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
    providers.push(
      GoogleProvider({
        clientId: process.env.AUTH_GOOGLE_ID,
        clientSecret: process.env.AUTH_GOOGLE_SECRET,
      }),
    );
  }

  if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
    providers.push(
      GitHubProvider({
        clientId: process.env.AUTH_GITHUB_ID,
        clientSecret: process.env.AUTH_GITHUB_SECRET,
      }),
    );
  }

  const devEmail = process.env.DEV_AUTH_EMAIL?.trim();
  const devPassword = process.env.DEV_AUTH_PASSWORD?.trim();
  if (process.env.NODE_ENV !== 'production' && devEmail && devPassword) {
    providers.push(
      CredentialsProvider({
        name: 'Development',
        credentials: {
          email: { label: 'Email', type: 'email' },
          password: { label: 'Password', type: 'password' },
        },
        async authorize(credentials) {
          if (
            credentials?.email === devEmail &&
            credentials?.password === devPassword
          ) {
            const email = devEmail;
            let user = await prisma.user.findUnique({ where: { email } });
            if (!user) {
              user = await prisma.user.create({
                data: { email, name: 'Development User', emailVerified: new Date() },
              });
            }
            return {
              id: user.id,
              email: user.email,
              name: user.name,
            };
          }
          return null;
        },
      }),
    );
  }

  if (providers.length === 0) {
    providers.push(
      CredentialsProvider({
        id: 'missing-config',
        name: 'Auth not configured',
        credentials: {},
        async authorize() {
          return null;
        },
      }),
    );
  }

  return providers;
}

const useSecureCookies = process.env.NODE_ENV === 'production';

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma) as Adapter,
  providers: buildProviders(),
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60,
  },
  cookies: {
    sessionToken: {
      name: useSecureCookies
        ? '__Secure-next-auth.session-token'
        : 'next-auth.session-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: useSecureCookies,
      },
    },
  },
  pages: {
    signIn: `/${routing.defaultLocale}/sign-in`,
  },
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user?.id) {
        token.sub = user.id;
      }

      const userId = token.sub;
      if (userId && (user?.id || trigger === 'update')) {
        const dbUser = await prisma.user.findUnique({
          where: { id: userId },
          select: { role: true },
        });
        token.role = (dbUser?.role ?? 'user') as AppRole;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.role = (token.role as AppRole | undefined) ?? 'user';
      }
      return session;
    },
  },
  secret: getAuthSecret(),
};
