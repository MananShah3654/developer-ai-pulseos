import { can } from '@pulseos/auth';
import { listInvitations, listMembers } from '@pulseos/application';
import { Mail, Users } from 'lucide-react';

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
    <main className="flex flex-col gap-6">
      <section className="shell-panel-strong space-y-4 p-8">
        <div className="eyebrow">
          <Users className="size-4" />
          Team access
        </div>
        <div className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
            Members
          </h1>
          <p className="max-w-2xl text-base leading-7 text-slate-600">
            Everyone with access to this organization, and the role that controls what they can
            see and change.
          </p>
        </div>
      </section>

      <section className="shell-panel p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-slate-950">Team</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            {members.length}
          </span>
        </div>

        <ul className="mt-5 space-y-3">
          {members.map((member) => (
            <li
              key={member.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
            >
              <span className="font-medium text-slate-900">{member.userId}</span>
              <span className="flex items-center gap-2">
                {member.status === 'SUSPENDED' && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
                    Suspended
                  </span>
                )}
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  {member.role}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {mayManage && (
        <section className="shell-panel p-6">
          <div className="flex items-center gap-2">
            <Mail className="size-5 text-sky-700" />
            <h2 className="text-xl font-semibold text-slate-950">Invite someone</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Send a teammate a link to join this organization with a given role.
          </p>

          <div className="mt-5">
            <InviteForm slug={slug} />
          </div>

          {invitations.length > 0 && (
            <div className="mt-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-700">Pending invitations</h3>
              <ul className="space-y-3">
                {invitations.map((invitation) => (
                  <li
                    key={invitation.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-4"
                  >
                    <span className="font-medium text-slate-900">{invitation.email}</span>
                    <span className="flex items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {invitation.role}
                      </span>
                      <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                        {invitation.status.toLowerCase()}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
