import { Activity, ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';

import { APP_NAME } from '@pulseos/shared';

import { Button } from '@/components/ui/button';
import { getIdentity, getMyOrganizations } from '@/server/request-context';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const identity = await getIdentity();
  const organizations = identity === null ? [] : await getMyOrganizations();

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <div className="text-muted-foreground flex items-center gap-2">
        <Activity className="size-4" />
        <span className="text-sm font-medium">Milestone 1 — Identity &amp; Tenancy</span>
      </div>

      <h1 className="text-4xl font-semibold tracking-tight text-balance">{APP_NAME}</h1>

      {identity === null ? (
        <>
          <p className="text-muted-foreground text-pretty">
            Sign in to create an organization or accept an invitation.
          </p>

          <div>
            <Button asChild>
              <Link href="/sign-in">
                Sign in
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-muted-foreground text-pretty">Signed in as {identity.email}.</p>

          {organizations.length > 0 && (
            <ul className="divide-y rounded-md border">
              {organizations.map(({ organization, role }) => (
                <li key={organization.id}>
                  <Link
                    href={`/org/${organization.slug}`}
                    className="hover:bg-accent flex items-center justify-between px-4 py-3 text-sm"
                  >
                    <span className="font-medium">{organization.name}</span>
                    <span className="text-muted-foreground">{role}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/org/new">
                <Plus />
                New organization
              </Link>
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
