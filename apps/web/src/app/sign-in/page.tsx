'use client';

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { ArrowRight, ShieldCheck, Sparkles, Workflow } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { Button } from '@/components/ui/button';
import { getFirebaseAuthClient } from '@/lib/firebase-client';

/**
 * Sign-in / sign-up (§8).
 *
 * The Firebase ID token obtained here is posted once to /api/auth/session and
 * then discarded. It is never stored in localStorage or a readable cookie -
 * the server sets an httpOnly session cookie instead.
 */
/**
 * `next` comes from the URL query string — anyone can link to `/sign-in`
 * with an arbitrary value. Only a same-origin relative path is safe to hand
 * to `router.push` (§52): a bare `/` prevents `//evil.example` (protocol-
 * relative) and `https://evil.example` (absolute) from ever being used to
 * redirect a freshly-authenticated user off-site.
 */
function safeNextPath(value: string | null): string {
  if (value === null || !value.startsWith('/') || value.startsWith('//')) return '/';

  return value;
}

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));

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
    <main className="mx-auto grid min-h-screen max-w-7xl gap-6 px-6 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-10">
      <section className="shell-panel-strong relative overflow-hidden p-8 lg:p-12">
        <div className="absolute inset-x-0 top-0 h-40 bg-[radial-gradient(circle_at_top_left,rgba(37,99,235,0.22),transparent_60%),radial-gradient(circle_at_top_right,rgba(14,165,233,0.18),transparent_45%)]" />
        <div className="relative flex flex-col gap-8">
          <div className="eyebrow">
            <Sparkles className="size-4" />
            PulseOS workspace access
          </div>

          <div className="space-y-4">
            <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-balance text-slate-950 lg:text-5xl">
              {mode === 'sign-up'
                ? 'Create a calm operating layer for your team.'
                : 'Step back into the execution cockpit.'}
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-600 lg:text-lg">
              Sign in to manage work, review AI actions, and keep delivery context visible to the
              people building the product.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: Workflow,
                title: 'One shared system',
                body: 'Projects, work, meetings, and integrations point to the same execution story.',
              },
              {
                icon: ShieldCheck,
                title: 'Secure sessions',
                body: 'Browser auth is exchanged for an httpOnly server session before product access.',
              },
              {
                icon: ArrowRight,
                title: 'Fast re-entry',
                body: 'Jump from sign-in straight to the organization route you were heading toward.',
              },
            ].map((item) => (
              <div key={item.title} className="rounded-[1.4rem] border border-white/70 bg-white/75 p-5">
                <item.icon className="size-5 text-sky-700" />
                <h2 className="mt-4 font-semibold text-slate-950">{item.title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="shell-panel mx-auto w-full max-w-md p-6 lg:p-8">
        <div className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">
            {mode === 'sign-up' ? 'Create account' : 'Sign in'}
          </p>
          <h2 className="text-3xl font-semibold tracking-tight text-slate-950">
            {mode === 'sign-up' ? 'Start your workspace' : 'Welcome back'}
          </h2>
          <p className="text-sm leading-6 text-slate-600">
            Use email and password or continue with Google.
          </p>
        </div>

        <form onSubmit={handleEmailSubmit} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="border-input h-11 rounded-xl border bg-white px-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
            />
          </label>

          <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
            Password
            <input
              type="password"
              required
              minLength={8}
              autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="border-input h-11 rounded-xl border bg-white px-3 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
            />
          </label>

          {error !== null && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}

          <Button type="submit" className="mt-2 h-11 rounded-xl" disabled={pending}>
            {pending ? 'Working...' : mode === 'sign-up' ? 'Create account' : 'Sign in'}
          </Button>
        </form>

        <div className="mt-4 flex flex-col gap-3">
          <Button
            variant="outline"
            className="h-11 rounded-xl bg-white"
            onClick={handleGoogle}
            disabled={pending}
          >
            Continue with Google
          </Button>

          <button
            type="button"
            className="text-sm text-slate-500 underline-offset-4 hover:text-slate-700 hover:underline"
            onClick={() => {
              setMode(mode === 'sign-up' ? 'sign-in' : 'sign-up');
              setError(null);
            }}
          >
            {mode === 'sign-up'
              ? 'Already have an account? Sign in'
              : 'New here? Create an account'}
          </button>
        </div>
      </section>
    </main>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<main className="p-6 text-sm">Loading...</main>}>
      <SignInForm />
    </Suspense>
  );
}
