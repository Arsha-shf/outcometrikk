'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { resolvePostLoginRedirect, SignIn } from '@outcometrik/access';

function LoginPageContent() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');
  const notice =
    searchParams.get('unauthorized') === '1'
      ? 'Your account does not have permission for that workspace. Sign in with an authorized account.'
      : null;

  return (
    <SignIn
      notice={notice}
      onSignedIn={(session) => {
        window.location.replace(resolvePostLoginRedirect(session, nextPath));
      }}
    />
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageContent />
    </Suspense>
  );
}
