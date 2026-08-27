import { can } from '@pulseos/auth';
import { AppError } from '@pulseos/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { type NavItem, OrgNav } from '@/components/org-nav';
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
  let items: NavItem[];
  let roleLabel: string;

  try {
    const { organization, ctx } = await requireTenantContext(slug);

    organizationName = organization.name;
    roleLabel = ctx.roles.join(' · ');

    // Driven by permissions rather than role names, so the nav follows the
    // matrix in @pulseos/auth automatically.
    items = [
      { href: `/org/${slug}`, label: 'Overview' },
      // Command Center is the oversight page (§33); My Focus is the
      // per-developer page (§34). Both branch on permission, matching the
      // oversight/focus split the Overview page already makes.
      ...(can(ctx, 'work.change_priority')
        ? [{ href: `/org/${slug}/command-center`, label: 'Command Center' }]
        : []),
      ...(can(ctx, 'work.read') ? [{ href: `/org/${slug}/focus`, label: 'My Focus' }] : []),
      ...(can(ctx, 'work.read') ? [{ href: `/org/${slug}/work`, label: 'Work' }] : []),
      ...(can(ctx, 'project.read') ? [{ href: `/org/${slug}/projects`, label: 'Projects' }] : []),
      ...(can(ctx, 'members.read') ? [{ href: `/org/${slug}/members`, label: 'Members' }] : []),
      // AI, Jira and Approvals (Milestones 5-6) — same permission-driven pattern.
      ...(can(ctx, 'ai.query') ? [{ href: `/org/${slug}/ai`, label: 'Ask AI' }] : []),
      ...(can(ctx, 'jira.write')
        ? [{ href: `/org/${slug}/integrations`, label: 'Integrations' }]
        : []),
      ...(can(ctx, 'approval.review')
        ? [{ href: `/org/${slug}/approvals`, label: 'Approvals' }]
        : []),
      // Document upload (Milestone 8) — see document-service.ts for why
      // this reuses meeting.upload rather than a separate permission.
      ...(can(ctx, 'meeting.upload')
        ? [{ href: `/org/${slug}/documents`, label: 'Documents' }]
        : []),
      ...(can(ctx, 'meeting.upload') ? [{ href: `/org/${slug}/meetings`, label: 'Meetings' }] : []),
    ];
  } catch (error) {
    const category = AppError.isAppError(error) ? error.category : 'INTERNAL_ERROR';

    if (category === 'AUTHENTICATION_ERROR') {
      redirect(`/sign-in?next=/org/${slug}`);
    }

    // Authorization failures render as "not available" in the UI, matching the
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
      <OrgNav organizationName={organizationName} items={items} roleLabel={roleLabel} />
      <div className="mx-auto max-w-5xl px-6 py-8">{children}</div>
    </div>
  );
}
