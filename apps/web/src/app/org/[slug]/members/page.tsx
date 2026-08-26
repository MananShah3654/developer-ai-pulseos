import { can } from '@pulseos/auth';
import { listInvitations, listMembers } from '@pulseos/application';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

import { InviteForm } from './invite-form';

export default async function MembersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);
  const deps = getServiceDeps();

  // listMembers authorizes members.read itself; this only decides what to
  // render, never whether the action is allowed.
  const members = await listMembers(deps, ctx);
  const mayManage = can(ctx, 'members.manage');
  const invitations = mayManage ? await listInvitations(deps, ctx) : [];

  return (
    <main className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Members</h1>

        <ul className="divide-y text-sm">
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between py-2">
              <span>{member.userId}</span>
              <span className="text-muted-foreground">
                {member.role}
                {member.status === 'SUSPENDED' && ' · suspended'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {mayManage && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Invite someone</h2>
          <InviteForm slug={slug} />

          {invitations.length > 0 && (
            <ul className="divide-y text-sm">
              {invitations.map((invitation) => (
                <li key={invitation.id} className="flex items-center justify-between py-2">
                  <span>{invitation.email}</span>
                  <span className="text-muted-foreground">
                    {invitation.role} · {invitation.status.toLowerCase()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
