import { getOrganization } from '@pulseos/application';

import { getServiceDeps } from '@/server/deps';
import { requireTenantContext } from '@/server/request-context';

export default async function OrganizationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx } = await requireTenantContext(slug);

  const organization = await getOrganization(getServiceDeps(), ctx);

  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{organization.name}</h1>

      <dl className="text-sm">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">Your role</dt>
          <dd>{ctx.roles.join(', ')}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">URL</dt>
          <dd>/org/{organization.slug}</dd>
        </div>
      </dl>

      <p className="text-muted-foreground text-sm">
        Projects and work items arrive in Milestone 2.
      </p>
    </main>
  );
}
