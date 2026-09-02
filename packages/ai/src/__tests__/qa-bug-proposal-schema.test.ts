import { describe, expect, it } from 'vitest';

import { QaBugProposalSchema } from '../schemas/qa-bug-proposal';

/** MILESTONE 11 REQUIRED TEST: "Unit test for bug-proposal schema validation." */

function validProposal() {
  return {
    title: 'Checkout: submit button stays disabled after a validation error',
    description: 'Fixing the email field does not re-enable the submit button.',
    stepsToReproduce: [
      'Open checkout with an empty email field.',
      'Submit the form and see the validation error.',
      'Fill in a valid email.',
    ],
    expectedBehavior: 'The submit button re-enables once the field is valid.',
    actualBehavior: 'The submit button stays disabled.',
    severity: 'HIGH',
    confidence: 0.7,
  };
}

describe('QaBugProposalSchema', () => {
  it('accepts a well-formed bug proposal', () => {
    expect(QaBugProposalSchema.safeParse(validProposal()).success).toBe(true);
  });

  it('accepts null expectedBehavior and actualBehavior — a report may not state either', () => {
    const result = { ...validProposal(), expectedBehavior: null, actualBehavior: null };

    expect(QaBugProposalSchema.safeParse(result).success).toBe(true);
  });

  it('rejects a title shorter than the minimum length', () => {
    const malformed = { ...validProposal(), title: 'ab' };

    expect(QaBugProposalSchema.safeParse(malformed).success).toBe(false);
  });

  it('rejects an empty stepsToReproduce array', () => {
    const malformed = { ...validProposal(), stepsToReproduce: [] };

    expect(QaBugProposalSchema.safeParse(malformed).success).toBe(false);
  });

  it('rejects an unknown severity', () => {
    const malformed = { ...validProposal(), severity: 'CATASTROPHIC' };

    expect(QaBugProposalSchema.safeParse(malformed).success).toBe(false);
  });

  it('rejects a confidence outside 0-1', () => {
    expect(QaBugProposalSchema.safeParse({ ...validProposal(), confidence: 1.5 }).success).toBe(false);
    expect(QaBugProposalSchema.safeParse({ ...validProposal(), confidence: -0.1 }).success).toBe(false);
  });

  it('rejects a missing description', () => {
    const { description: _description, ...withoutDescription } = validProposal();

    expect(QaBugProposalSchema.safeParse(withoutDescription).success).toBe(false);
  });

  it('rejects a completely malformed payload, such as free-form prose', () => {
    expect(QaBugProposalSchema.safeParse('The submit button seems broken.').success).toBe(false);
  });
});
