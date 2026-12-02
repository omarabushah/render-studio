import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { requireAuthRedirect } from '@/lib/auth/require-auth-redirect';
import { requireUserId } from '@/lib/auth/session';
import { countRenderHistory, listRenderHistory } from '@/lib/render/history';
import { ProjectsGrid } from '@/features/my-projects/ProjectsGrid';
import { FolderOpen } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = { title: 'My Projects' };

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function MyProjectsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAuthRedirect(locale, `/${locale}/my-projects`);

  const userId = await requireUserId();
  const [{ entries, nextCursor }, total] = await Promise.all([
    listRenderHistory(userId, { limit: 24 }),
    countRenderHistory(userId),
  ]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 shadow-[0_0_24px_oklch(0.7_0.15_180/30%)] sm:h-11 sm:w-11">
          <FolderOpen className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold sm:text-2xl">My Projects</h1>
          <p className="text-sm text-muted-foreground">
            Every render you generate is saved here automatically
          </p>
        </div>
        <Badge
          variant="outline"
          className="ms-auto shrink-0 border-teal-500/30 bg-gradient-to-r from-emerald-500/15 to-cyan-500/15 text-teal-300"
        >
          {total} {total === 1 ? 'render' : 'renders'}
        </Badge>
      </div>

      <ProjectsGrid initialEntries={entries} initialCursor={nextCursor} />
    </div>
  );
}
