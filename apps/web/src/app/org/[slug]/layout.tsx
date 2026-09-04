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
 * action - this layout is a convenience, not the enforcement point.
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
    roleLabel = ctx.roles.join(' / ');

    // Driven by permissions rather than role names, so the nav follows the
    // matrix in @pulseos/auth automatically.
    items = [
      { href: `/org/${slug}`, label: 'Overview', exact: true },
      ...(can(ctx, 'work.read') ? [{ href: `/org/${slug}/inbox`, label: 'Inbox' }] : []),
      ...(can(ctx, 'work.change_priority')
        ? [{ href: `/org/${slug}/command-center`, label: 'Command Center' }]
        : []),
      ...(can(ctx, 'work.read') ? [{ href: `/org/${slug}/focus`, label: 'My Focus' }] : []),
      ...(can(ctx, 'work.read') ? [{ href: `/org/${slug}/work`, label: 'Work' }] : []),
      ...(can(ctx, 'work.change_status') ? [{ href: `/org/${slug}/qa`, label: 'QA' }] : []),
      ...(can(ctx, 'project.read') ? [{ href: `/org/${slug}/projects`, label: 'Projects' }] : []),
      ...(can(ctx, 'members.read') ? [{ href: `/org/${slug}/members`, label: 'Members' }] : []),
      ...(can(ctx, 'ai.query') ? [{ href: `/org/${slug}/ai`, label: 'Ask AI' }] : []),
      ...(can(ctx, 'jira.write')
        ? [{ href: `/org/${slug}/integrations`, label: 'Integrations' }]
        : []),
      ...(can(ctx, 'approval.review')
        ? [{ href: `/org/${slug}/approvals`, label: 'Approvals' }]
        : []),
      ...(can(ctx, 'agent.read')
        ? [{ href: `/org/${slug}/workforce`, label: 'Workforce' }]
        : []),
      ...(can(ctx, 'goal.read') ? [{ href: `/org/${slug}/goals`, label: 'Goals' }] : []),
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

    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 px-6">
        <div className="shell-panel p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Not available</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            You do not have access to this organization.
          </p>
          <Link href="/" className="mt-4 inline-flex text-sm font-medium text-sky-700 hover:text-sky-900">
            Back
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[32rem] bg-[radial-gradient(circle_at_top,rgba(37,99,235,0.16),transparent_45%),radial-gradient(circle_at_right,rgba(14,165,233,0.18),transparent_28%)]" />
      <OrgNav organizationName={organizationName} items={items} roleLabel={roleLabel} />
      <div className="mx-auto max-w-7xl px-6 py-8 lg:py-10">{children}</div>
    </div>
  );
}
