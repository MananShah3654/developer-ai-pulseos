import { extractText, getDocumentProxy } from 'unpdf';

import { externalProviderError } from '@pulseos/shared';

/**
 * Per-page text extraction (§32) — real, working code, not a stub or a
 * network-dependent integration: `unpdf` is a pure-JS/WASM PDF.js build, so
 * unlike the Jira/Anthropic/GitHub adapters this has no "unverified live"
 * caveat. Per-page granularity (`mergePages: false`) is what makes a page
 * number on an extracted item real evidence rather than a guess.
 */
export interface ExtractedPages {
  readonly totalPages: number;
  readonly pages: readonly string[];
}

export async function extractPdfPages(data: Buffer): Promise<ExtractedPages> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const { totalPages, text } = await extractText(pdf, { mergePages: false });

    return { totalPages, pages: Array.isArray(text) ? text : [text] };
  } catch (cause) {
    throw externalProviderError('Failed to extract text from PDF', {
      code: 'document.pdf_extraction_failed',
      cause,
    });
  }
}

/** A plain-text upload is treated as a single page — there is no page boundary to preserve. */
export function extractTxtPages(data: Buffer): ExtractedPages {
  return { totalPages: 1, pages: [data.toString('utf8')] };
}
