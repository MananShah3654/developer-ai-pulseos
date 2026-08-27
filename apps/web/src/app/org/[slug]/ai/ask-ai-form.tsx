'use client';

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
    <div className="flex flex-col gap-4">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          required
          placeholder="What's blocked? Who's overloaded? What's at risk?"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          className="border-input h-10 flex-1 rounded-md border px-3 text-sm"
        />
        <Button type="submit" disabled={pending}>
          {pending ? 'Asking…' : 'Ask'}
        </Button>
      </form>

      {error !== null && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      {result !== null && (
        <div className="flex flex-col gap-3 rounded-md border p-4">
          <p className="text-sm whitespace-pre-wrap">{result.answer ?? '(no answer)'}</p>

          <button
            type="button"
            onClick={() => setShowTrail((value) => !value)}
            className="text-muted-foreground w-fit text-xs underline underline-offset-4"
          >
            {showTrail ? 'Hide' : 'Show'} audit trail (run {result.agentRunId})
          </button>

          {showTrail && (
            <ol className="text-muted-foreground flex flex-col gap-1 text-xs">
              {result.steps.map((step, index) => (
                <li key={`${step.step}-${index}`}>
                  <span className="font-medium">{step.step}</span> — {step.summary}
                </li>
              ))}
              {result.actions.map((action, index) => (
                <li key={`${action.toolName}-${index}`}>
                  Tool call: <span className="font-medium">{action.toolName}</span> →{' '}
                  {action.result}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
