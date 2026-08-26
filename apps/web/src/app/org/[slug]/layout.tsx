import Link from 'next/link';
import { redirect } from 'next/navigation';

import { AppError } from '@pulseos/shared';

import { requireTenantContext } from '@/server/request-context';

/**
 * Organization shell.
 *
 * Resolving the tenant context here means an unauthorized visitor never sees
 * any part of the organization UI. Each route below still authorizes its own
 * action — this layout is a convenience, not the enforcement point.
 */
export default async function OrganizationLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let organizationName: string;

  try {
    const { organization } = await requireTenantContext(slug);
    organizationName = organization.name;
  } catch (error) {
    const category = AppError.isAppError(error) ? error.category : 'INTERNAL_ERROR';

    if (category === 'AUTHENTICATION_ERROR') {
      redirect(`/sign-in?next=/org/${slug}`);
    }

    // Authorization failures render as "not found" in the UI, matching the
    // API's refusal to confirm that an organization exists.
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-3 px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Not available</h1>
        <p className="text-muted-foreground text-sm">
          You do not have access to this organization.
        </p>
        <Link href="/" className="text-sm underline underline-offset-4">
          Back
        </Link>
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="border-b">
        <nav className="mx-auto flex max-w-4xl items-center gap-4 px-6 py-3 text-sm">
          <Link href={`/org/${slug}`} className="font-medium">
            {organizationName}
          </Link>
          <Link
            href={`/org/${slug}/members`}
            className="text-muted-foreground hover:text-foreground"
          >
            Members
          </Link>
        </nav>
      </header>

      <div className="mx-auto max-w-4xl px-6 py-8">{children}</div>
    </div>
  );
}
