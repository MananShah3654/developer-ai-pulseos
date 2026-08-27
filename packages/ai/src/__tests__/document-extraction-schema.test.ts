import { describe, expect, it } from 'vitest';

import { DocumentExtractionResultSchema } from '../schemas/document-extraction';

/** MILESTONE 8 REQUIRED TEST: "Unit test for extraction schema validation (reject malformed AI output)." */

function validResult() {
  return {
    summary: 'A short document about refunds.',
    items: [
      {
        type: 'REQUIREMENT',
        title: 'Support partial refunds',
        description: 'The system must support partial refunds.',
        pageNumber: 1,
      },
    ],
    suggestedProjectName: 'Payment Platform',
  };
}

describe('DocumentExtractionResultSchema', () => {
  it('accepts a well-formed extraction result', () => {
    expect(DocumentExtractionResultSchema.safeParse(validResult()).success).toBe(true);
  });

  it('accepts a null suggestedProjectName and a null pageNumber', () => {
    const result = {
      ...validResult(),
      suggestedProjectName: null,
      items: [{ ...validResult().items[0], pageNumber: null }],
    };

    expect(DocumentExtractionResultSchema.safeParse(result).success).toBe(true);
  });

  it('rejects an item with an unknown type', () => {
    const malformed = {
      ...validResult(),
      items: [{ ...validResult().items[0], type: 'RANDOM_INVENTED_TYPE' }],
    };

    expect(DocumentExtractionResultSchema.safeParse(malformed).success).toBe(false);
  });

  it('rejects a title that is too short to be meaningful', () => {
    const malformed = { ...validResult(), items: [{ ...validResult().items[0], title: 'ab' }] };

    expect(DocumentExtractionResultSchema.safeParse(malformed).success).toBe(false);
  });

  it('rejects a zero or negative page number — pages are 1-indexed', () => {
    const zero = { ...validResult(), items: [{ ...validResult().items[0], pageNumber: 0 }] };
    const negative = { ...validResult(), items: [{ ...validResult().items[0], pageNumber: -1 }] };

    expect(DocumentExtractionResultSchema.safeParse(zero).success).toBe(false);
    expect(DocumentExtractionResultSchema.safeParse(negative).success).toBe(false);
  });

  it('rejects a non-integer page number', () => {
    const malformed = { ...validResult(), items: [{ ...validResult().items[0], pageNumber: 1.5 }] };

    expect(DocumentExtractionResultSchema.safeParse(malformed).success).toBe(false);
  });

  it('rejects a missing summary', () => {
    const { summary: _summary, ...withoutSummary } = validResult();

    expect(DocumentExtractionResultSchema.safeParse(withoutSummary).success).toBe(false);
  });

  it('rejects a completely malformed payload, such as free-form prose', () => {
    expect(
      DocumentExtractionResultSchema.safeParse('The document mentions a few requirements.').success,
    ).toBe(false);
  });

  it('rejects an items array that is not an array', () => {
    const malformed = { ...validResult(), items: 'not-an-array' };

    expect(DocumentExtractionResultSchema.safeParse(malformed).success).toBe(false);
  });
});
