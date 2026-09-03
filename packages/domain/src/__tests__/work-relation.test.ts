import { describe, expect, it } from 'vitest';

import {
  createWorkRelation,
  invalidateWorkRelation,
  isSameWorkRelation,
  isWorkRelationValid,
} from '../work-relation';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-01T00:10:00.000Z');

function baseRelation() {
  return createWorkRelation({
    id: 'rel_1',
    organizationId: 'org_1',
    sourceType: 'COMMITMENT',
    sourceId: 'commit_1',
    relationType: 'DECIDED',
    targetType: 'WORK_ITEM',
    targetId: 'work_1',
    provenance: 'SYSTEM_DERIVED',
    now: NOW,
  });
}

describe('createWorkRelation', () => {
  it('starts valid (validTo null) with confidence defaulting to 1.0', () => {
    const relation = baseRelation();
    expect(relation.validTo).toBeNull();
    expect(relation.confidence).toBe(1);
    expect(relation.validFrom).toEqual(NOW);
  });

  it('clamps confidence into [0, 1]', () => {
    const tooHigh = createWorkRelation({ ...baseInput(), confidence: 5 });
    const tooLow = createWorkRelation({ ...baseInput(), confidence: -2 });
    expect(tooHigh.confidence).toBe(1);
    expect(tooLow.confidence).toBe(0);
  });
});

function baseInput() {
  return {
    id: 'rel_x',
    organizationId: 'org_1',
    sourceType: 'REQUIREMENT' as const,
    sourceId: 'req_1',
    relationType: 'REQUIRES' as const,
    targetType: 'WORK_ITEM' as const,
    targetId: 'work_1',
    provenance: 'AI_INFERRED' as const,
    now: NOW,
  };
}

describe('isWorkRelationValid / invalidateWorkRelation', () => {
  it('a fresh relation is valid', () => {
    expect(isWorkRelationValid(baseRelation(), NOW)).toBe(true);
  });

  it('invalidation sets validTo (never deletes) and makes it invalid from that point on', () => {
    const invalidated = invalidateWorkRelation(baseRelation(), LATER);
    expect(invalidated.validTo).toEqual(LATER);
    expect(isWorkRelationValid(invalidated, LATER)).toBe(false);
    // Still queryable — the edge's history is preserved, not destroyed.
    expect(invalidated.sourceId).toBe('commit_1');
  });

  it('invalidating an already-invalid relation is a no-op', () => {
    const invalidated = invalidateWorkRelation(baseRelation(), NOW);
    const invalidatedAgain = invalidateWorkRelation(invalidated, LATER);
    expect(invalidatedAgain.validTo).toEqual(NOW);
  });
});

describe('isSameWorkRelation', () => {
  it('true for the same source/relation/target triple regardless of provenance/confidence', () => {
    const a = baseRelation();
    const b = createWorkRelation({
      id: 'rel_2',
      organizationId: 'org_1',
      sourceType: 'COMMITMENT',
      sourceId: 'commit_1',
      relationType: 'DECIDED',
      targetType: 'WORK_ITEM',
      targetId: 'work_1',
      provenance: 'HUMAN_CONFIRMED',
      confidence: 0.3,
      now: LATER,
    });
    expect(isSameWorkRelation(a, b)).toBe(true);
  });

  it('false when any part of the triple differs', () => {
    const a = baseRelation();
    const differentTarget = createWorkRelation({
      id: 'rel_3',
      organizationId: 'org_1',
      sourceType: 'COMMITMENT',
      sourceId: 'commit_1',
      relationType: 'DECIDED',
      targetType: 'WORK_ITEM',
      targetId: 'work_2',
      provenance: 'SYSTEM_DERIVED',
      now: NOW,
    });
    expect(isSameWorkRelation(a, differentTarget)).toBe(false);
  });
});
