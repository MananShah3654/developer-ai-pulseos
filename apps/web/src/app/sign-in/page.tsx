'use client';

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { Button } from '@/components/ui/button';
import { getFirebaseAuthClient } from '@/lib/firebase-client';

/**
 * Sign-in / sign-up (§8).
 *
 * The Firebase ID token obtained here is posted once to /api/auth/session and
 * then discarded. It is never stored in localStorage or a readable cookie —
 * the server sets an httpOnly session cookie instead.
 */
function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next') ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function establishSession(idToken: string) {
    const response = await fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      throw new Error(body?.error?.message ?? 'Could not sign you in.');
    }

    router.push(next);
    router.refresh();
  }

  async function handleEmailSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const auth = getFirebaseAuthClient();

      const credential =
        mode === 'sign-up'
          ? await createUserWithEmailAndPassword(auth, email, password)
          : await signInWithEmailAndPassword(auth, email, password);

      await establishSession(await credential.user.getIdToken());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign you in.');
      setPending(false);
    }
  }

  async function handleGoogle() {
    setPending(true);
    setError(null);

    try {
      const credential = await signInWithPopup(getFirebaseAuthClient(), new GoogleAuthProvider());

      await establishSession(await credential.user.getIdToken());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign you in.');
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {mode === 'sign-up' ? 'Create your account' : 'Sign in'}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">PulseOS</p>
      </div>

      <form onSubmit={handleEmailSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="border-input h-9 rounded-md border px-3 text-sm"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          Password
          <input
            type="password"
            required
            minLength={8}
            autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="border-input h-9 rounded-md border px-3 text-sm"
          />
        </label>

        {error !== null && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}

        <Button type="submit" disabled={pending}>
          {pending ? 'Working…' : mode === 'sign-up' ? 'Create account' : 'Sign in'}
        </Button>
      </form>

      <Button variant="outline" onClick={handleGoogle} disabled={pending}>
        Continue with Google
      </Button>

      <button
        type="button"
        className="text-muted-foreground text-sm underline-offset-4 hover:underline"
        onClick={() => {
          setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up');
          setError(null);
        }}
      >
        {mode === 'sign-up' ? 'Already have an account? Sign in' : 'New here? Create an account'}
      </button>
    </main>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<main className="p-6 text-sm">Loading…</main>}>
      <SignInForm />
    </Suspense>
  );
}
