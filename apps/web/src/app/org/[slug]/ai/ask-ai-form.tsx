'use client';

import { ChevronDown, ChevronUp, MessageCircleQuestion, ShieldCheck, Wrench } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

interface AskAiResponse {
  readonly agentRunId: string;
  readonly answer: string | null;
  readonly status: string;
  readonly steps: readonly { step: string; summary: string }[];
  readonly actions: readonly { toolName: string; result: string }[];
}

export function AskAiForm({ slug }: { slug: string }) {
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AskAiResponse | null>(null);
  const [showTrail, setShowTrail] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setResult(null);

    const response = await fetch(`/api/org/${slug}/ai/ask`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question }),
    });

    const body = (await response.json().catch(() => null)) as
      (AskAiResponse & { error?: { message?: string } }) | null;

    if (!response.ok) {
      setError(body?.error?.message ?? 'The assistant could not answer that.');
      setPending(false);
      return;
    }

    setResult(body);
    setPending(false);
  }

  return (
    <section className="shell-panel space-y-5 p-6">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <MessageCircleQuestion className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            required
            placeholder="What's blocked? Who's overloaded? What's at risk?"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            className="border-input h-11 w-full rounded-xl border bg-white pr-3 pl-9 text-sm outline-none transition focus:border-sky-300 focus:ring-4 focus:ring-sky-100"
          />
        </div>
        <Button type="submit" className="h-11 rounded-xl" disabled={pending}>
          {pending ? 'Asking…' : 'Ask'}
        </Button>
      </form>

      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {result === null && !pending && error === null && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 px-4 py-6 text-sm text-slate-600">
          Ask a question above to get an answer grounded in your organization&apos;s real data —
          no invented facts, every claim traces to an audited tool call.
        </div>
      )}

      {result !== null && (
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/80 p-5">
          <div className="eyebrow">
            <ShieldCheck className="size-4" />
            Grounded in real data
          </div>

          <p className="text-sm leading-6 whitespace-pre-wrap text-slate-800">
            {result.answer ?? '(no answer)'}
          </p>

          <button
            type="button"
            onClick={() => setShowTrail((value) => !value)}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
          >
            {showTrail ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            {showTrail ? 'Hide' : 'Show'} audit trail (run {result.agentRunId})
          </button>

          {showTrail && (
            <div className="space-y-3 border-t border-slate-200/80 pt-4">
              {result.steps.map((step, index) => (
                <div key={`${step.step}-${index}`}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {step.step}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">{step.summary}</p>
                </div>
              ))}
              {result.actions.map((action, index) => (
                <div key={`${action.toolName}-${index}`} className="flex items-start gap-2">
                  <Wrench className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                  <p className="text-sm text-slate-700">
                    <span className="font-medium text-slate-900">{action.toolName}</span> →{' '}
                    {action.result}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
