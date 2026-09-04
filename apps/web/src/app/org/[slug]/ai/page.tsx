import { Sparkles } from 'lucide-react';

import { AskAiForm } from './ask-ai-form';

export const dynamic = 'force-dynamic';

/**
 * "Ask the Company" (§37, Milestone 5).
 *
 * Access is `ai.query`-gated at the service layer (`askAi` calls
 * `authorize`), not by this page — a signed-in user without the permission
 * still sees the form, and the API call fails with a normal authorization
 * error, same as every other page in this app (§46: hiding a link is
 * presentation only).
 */
export default async function AskAiPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  return (
    <main className="flex flex-col gap-8">
      <section className="shell-panel-strong space-y-4 p-8">
        <div className="eyebrow">
          <Sparkles className="size-4" />
          Grounded Q&amp;A
        </div>
        <div className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance text-slate-950">
            Ask the company
          </h1>
          <p className="max-w-2xl text-base leading-7 text-slate-600">
            Grounded in your organization&apos;s real work — every answer traces back to an
            audited tool call.
          </p>
        </div>
      </section>

      <AskAiForm slug={slug} />
    </main>
  );
}
