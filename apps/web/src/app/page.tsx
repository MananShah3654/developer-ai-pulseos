import { ArrowRight, Activity } from 'lucide-react';
import Link from 'next/link';

import { APP_NAME } from '@pulseos/shared';

import { Button } from '@/components/ui/button';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Activity className="size-4" />
        <span className="text-sm font-medium">Milestone 0 — Foundation</span>
      </div>

      <h1 className="text-4xl font-semibold tracking-tight text-balance">{APP_NAME}</h1>

      <p className="text-muted-foreground text-pretty">
        Project skeleton only. No product features yet — identity, tenancy, and the work system
        arrive in later milestones.
      </p>

      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/api/health">
            Health endpoint
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </main>
  );
}
