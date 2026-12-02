import { Suspense } from 'react';
import { SignInForm } from '@/components/auth/SignInForm';

export default function SignInPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <SignInForm />
      </Suspense>
    </div>
  );
}
