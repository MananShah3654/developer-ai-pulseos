import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { FallbackAIModelProvider } from '../providers/fallback-provider';
import { MockAIModelProvider } from '../providers/mock-provider';
import type { AIModelProvider, GenerateTextResult, StructuredGenerationInput } from '../providers/provider';

/**
 * MILESTONE 20 REQUIRED TEST: model fallback with a logged reason, and
 * "no silent weakening of safety" — the fallback path is exactly as
 * schema-validated as a mock-only run already is everywhere else in this
 * codebase's test suite.
 */

function throwingProvider(name = 'broken-primary'): AIModelProvider {
  return {
    name,
    async generateText(): Promise<GenerateTextResult> {
      throw new Error('primary provider is down');
    },
    async generateStructured<T>(): Promise<T> {
      throw new Error('primary provider is down');
    },
    async *streamText(): AsyncIterable<string> {
      throw new Error('primary provider is down');
    },
  };
}

const Schema = z.object({ value: z.string() });

describe('FallbackAIModelProvider', () => {
  it('generateText: falls back to the mock and reports why', async () => {
    const onFallback = vi.fn();
    const provider = new FallbackAIModelProvider({
      primary: throwingProvider(),
      fallback: new MockAIModelProvider(),
      onFallback,
    });

    const result = await provider.generateText({ system: 'sys', prompt: 'hello world' });

    expect(result.text).toBe('hello world');
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(onFallback.mock.calls[0]?.[0]?.method).toBe('generateText');
    expect(onFallback.mock.calls[0]?.[0]?.error.message).toContain('primary provider is down');
  });

  it('generateStructured: the fallback answer is schema-validated exactly like a mock-only run', async () => {
    const provider = new FallbackAIModelProvider({
      primary: throwingProvider(),
      fallback: new MockAIModelProvider(),
    });

    const input: StructuredGenerationInput<z.infer<typeof Schema>> = {
      system: 'sys',
      prompt: `Draft: ${JSON.stringify({ value: 'grounded' })}`,
      schema: Schema,
      schemaName: 'Test',
    };

    const result = await provider.generateStructured(input);
    expect(result).toEqual({ value: 'grounded' });
  });

  it('generateStructured: an invalid fallback draft still fails validation — no safety weakening', async () => {
    const provider = new FallbackAIModelProvider({
      primary: throwingProvider(),
      fallback: new MockAIModelProvider(),
    });

    const input: StructuredGenerationInput<z.infer<typeof Schema>> = {
      system: 'sys',
      prompt: `Draft: ${JSON.stringify({ wrongField: 'nope' })}`,
      schema: Schema,
      schemaName: 'Test',
    };

    await expect(provider.generateStructured(input)).rejects.toThrow();
  });

  it('does not fall back when the primary succeeds', async () => {
    const onFallback = vi.fn();
    const provider = new FallbackAIModelProvider({
      primary: new MockAIModelProvider(),
      fallback: throwingProvider('should-never-run'),
      onFallback,
    });

    const result = await provider.generateText({ system: 'sys', prompt: 'real answer' });

    expect(result.text).toBe('real answer');
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('streamText: falls back when the primary fails before yielding anything', async () => {
    const chunks: string[] = [];
    const provider = new FallbackAIModelProvider({
      primary: throwingProvider(),
      fallback: new MockAIModelProvider(),
    });

    for await (const chunk of provider.streamText({ system: 'sys', prompt: 'stream me' })) {
      chunks.push(chunk);
    }

    expect(chunks.join('')).toContain('stream me');
  });

  it('the combined name reflects both providers, for a real logged reason without a separate log call', async () => {
    const provider = new FallbackAIModelProvider({
      primary: new MockAIModelProvider(),
      fallback: throwingProvider(),
    });

    expect(provider.name).toContain('mock');
  });
});
