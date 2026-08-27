import type { z } from 'zod';

/**
 * AI Model Abstraction (§19).
 *
 * The application never binds to one model vendor — every orchestrator call
 * goes through this interface, never directly at a provider SDK.
 */

export interface GenerateTextInput {
  readonly system: string;
  readonly prompt: string;
  readonly maxOutputTokens?: number;
}

export interface GenerateTextResult {
  readonly text: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface StructuredGenerationInput<T> {
  readonly system: string;
  readonly prompt: string;
  readonly schema: z.ZodType<T>;
  /** A short, stable name for the schema — providers that support tool-forced JSON use it as the tool name. */
  readonly schemaName: string;
  readonly maxOutputTokens?: number;
}

export interface AIModelProvider {
  readonly name: string;
  generateText(input: GenerateTextInput): Promise<GenerateTextResult>;
  generateStructured<T>(input: StructuredGenerationInput<T>): Promise<T>;
  streamText(input: GenerateTextInput): AsyncIterable<string>;
}
