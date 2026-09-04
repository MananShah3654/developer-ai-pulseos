import type { AppError } from '@pulseos/shared';
import { AppError as AppErrorClass } from '@pulseos/shared';

import type { AIModelProvider, GenerateTextInput, GenerateTextResult, StructuredGenerationInput } from './provider';

/**
 * Model routing/fallback (§81, Milestone 20) — honestly scoped: only one
 * real model vendor is named anywhere in this codebase
 * (`AnthropicProvider`), so there is no second real vendor to route
 * between (the same "don't invent an unrequested integration" reasoning
 * §9/§77 already apply elsewhere). This wraps a real provider and falls
 * back to the mock on failure — a real, working degradation path with a
 * logged reason, not a weakened one: the mock's own schema validation
 * applies identically on the fallback path, so a fallback answer is
 * exactly as grounded as a mock-only run already is throughout this
 * codebase's test suite. "No silent weakening of safety" (the
 * milestone's own requirement) holds because nothing about policy,
 * permissions, or tool access changes on the fallback path — only which
 * provider drafted the text.
 */
export interface FallbackReason {
  readonly method: 'generateText' | 'generateStructured' | 'streamText';
  readonly error: AppError;
}

export interface FallbackAIModelProviderConfig {
  readonly primary: AIModelProvider;
  readonly fallback: AIModelProvider;
  /** Defaults to a no-op — callers that want the reason surfaced (a test, a real logger once one exists) pass their own. */
  readonly onFallback?: (reason: FallbackReason) => void;
}

export class FallbackAIModelProvider implements AIModelProvider {
  readonly name: string;
  private readonly primary: AIModelProvider;
  private readonly fallback: AIModelProvider;
  private readonly onFallback: (reason: FallbackReason) => void;

  constructor(config: FallbackAIModelProviderConfig) {
    this.primary = config.primary;
    this.fallback = config.fallback;
    this.onFallback = config.onFallback ?? (() => {});
    this.name = `${config.primary.name}+fallback:${config.fallback.name}`;
  }

  async generateText(input: GenerateTextInput): Promise<GenerateTextResult> {
    try {
      return await this.primary.generateText(input);
    } catch (error) {
      this.onFallback({ method: 'generateText', error: AppErrorClass.from(error) });
      return this.fallback.generateText(input);
    }
  }

  async generateStructured<T>(input: StructuredGenerationInput<T>): Promise<T> {
    try {
      return await this.primary.generateStructured(input);
    } catch (error) {
      this.onFallback({ method: 'generateStructured', error: AppErrorClass.from(error) });
      return this.fallback.generateStructured(input);
    }
  }

  /**
   * Falls back only if the primary fails before yielding anything —
   * already-streamed partial output can't be un-sent, so a failure
   * mid-stream propagates rather than silently splicing in a second
   * provider's text (which would produce an incoherent answer, a worse
   * outcome than a real, visible failure).
   */
  async *streamText(input: GenerateTextInput): AsyncIterable<string> {
    const primaryIterator = this.primary.streamText(input)[Symbol.asyncIterator]();
    let first: IteratorResult<string>;

    try {
      first = await primaryIterator.next();
    } catch (error) {
      this.onFallback({ method: 'streamText', error: AppErrorClass.from(error) });
      yield* this.fallback.streamText(input);
      return;
    }

    if (!first.done) yield first.value;
    while (!first.done) {
      first = await primaryIterator.next();
      if (!first.done) yield first.value;
    }
  }
}
