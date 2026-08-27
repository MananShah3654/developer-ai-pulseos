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
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ask the company</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Grounded in your organization&apos;s real work — every answer traces back to an audited
          tool call.
        </p>
      </div>

      <AskAiForm slug={slug} />
    </main>
  );
}
