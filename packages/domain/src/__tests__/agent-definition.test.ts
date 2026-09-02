import { describe, expect, it } from 'vitest';

import {
  allowedAgentTransitionsFrom,
  createAgentDefinition,
  transitionAgentDefinition,
  updateAgentDefinition,
} from '../agent-definition';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-02T00:00:00.000Z');

function baseDefinition() {
  return createAgentDefinition({
    id: 'agent_1',
    organizationId: 'org_1',
    name: 'AI QA Engineer',
    modelProvider: 'mock',
    createdByUserId: 'user_1',
    now: NOW,
  });
}

describe('createAgentDefinition', () => {
  it('starts in DRAFT at version 1', () => {
    const definition = baseDefinition();

    expect(definition.status).toBe('DRAFT');
    expect(definition.version).toBe(1);
    expect(definition.skillIds).toEqual([]);
    expect(definition.permissions).toEqual([]);
    expect(definition.budget).toEqual({ maxRequestsPerDay: null, maxCostUsdPerMonth: null });
  });

  it('rejects a name that is too short', () => {
    expect(() =>
      createAgentDefinition({
        id: 'agent_1',
        organizationId: 'org_1',
        name: 'x',
        modelProvider: 'mock',
        createdByUserId: 'user_1',
        now: NOW,
      }),
    ).toThrowError();
  });
});

describe('agent lifecycle transitions', () => {
  it('allows the documented DRAFT -> TESTING -> ACTIVE -> PAUSED -> ACTIVE path', () => {
    let definition = baseDefinition();

    definition = transitionAgentDefinition(definition, 'TESTING', NOW);
    expect(definition.status).toBe('TESTING');

    definition = transitionAgentDefinition(definition, 'ACTIVE', NOW);
    expect(definition.status).toBe('ACTIVE');

    definition = transitionAgentDefinition(definition, 'PAUSED', NOW);
    expect(definition.status).toBe('PAUSED');

    definition = transitionAgentDefinition(definition, 'ACTIVE', NOW);
    expect(definition.status).toBe('ACTIVE');
  });

  it('allows retiring from every non-terminal status', () => {
    for (const status of ['DRAFT', 'TESTING', 'ACTIVE', 'PAUSED'] as const) {
      expect(allowedAgentTransitionsFrom(status)).toContain('RETIRED');
    }
  });

  it('RETIRED is terminal — no transition leads out of it', () => {
    expect(allowedAgentTransitionsFrom('RETIRED')).toEqual([]);

    const retired = transitionAgentDefinition(baseDefinition(), 'RETIRED', NOW);
    expect(() => transitionAgentDefinition(retired, 'DRAFT', NOW)).toThrowError();
    expect(() => transitionAgentDefinition(retired, 'ACTIVE', NOW)).toThrowError();
  });

  it('rejects skipping straight from DRAFT to ACTIVE', () => {
    expect(() => transitionAgentDefinition(baseDefinition(), 'ACTIVE', NOW)).toThrowError();
  });

  it('rejects an illegal transition from ACTIVE to DRAFT', () => {
    let definition = baseDefinition();
    definition = transitionAgentDefinition(definition, 'TESTING', NOW);
    definition = transitionAgentDefinition(definition, 'ACTIVE', NOW);

    expect(() => transitionAgentDefinition(definition, 'DRAFT', NOW)).toThrowError();
  });

  it('allows TESTING back to DRAFT for more edits', () => {
    let definition = baseDefinition();
    definition = transitionAgentDefinition(definition, 'TESTING', NOW);
    definition = transitionAgentDefinition(definition, 'DRAFT', NOW);

    expect(definition.status).toBe('DRAFT');
  });
});

describe('updateAgentDefinition', () => {
  it('bumps the version and updates fields while DRAFT', () => {
    const definition = baseDefinition();
    const updated = updateAgentDefinition(
      definition,
      { name: 'AI QA Engineer v2', skillIds: ['skill_1'], budget: { maxRequestsPerDay: 100, maxCostUsdPerMonth: 50 } },
      LATER,
    );

    expect(updated.version).toBe(2);
    expect(updated.name).toBe('AI QA Engineer v2');
    expect(updated.skillIds).toEqual(['skill_1']);
    expect(updated.budget).toEqual({ maxRequestsPerDay: 100, maxCostUsdPerMonth: 50 });
    expect(updated.updatedAt).toEqual(LATER);
  });

  it('allows edits while TESTING', () => {
    let definition = baseDefinition();
    definition = transitionAgentDefinition(definition, 'TESTING', NOW);

    const updated = updateAgentDefinition(definition, { name: 'Renamed' }, LATER);
    expect(updated.name).toBe('Renamed');
  });

  it('refuses to edit an ACTIVE definition in place — must be paused/re-drafted first', () => {
    let definition = baseDefinition();
    definition = transitionAgentDefinition(definition, 'TESTING', NOW);
    definition = transitionAgentDefinition(definition, 'ACTIVE', NOW);

    expect(() => updateAgentDefinition(definition, { name: 'Sneaky live edit' }, LATER)).toThrowError();
  });

  it('refuses to edit a RETIRED definition', () => {
    const retired = transitionAgentDefinition(baseDefinition(), 'RETIRED', NOW);

    expect(() => updateAgentDefinition(retired, { name: 'Resurrected' }, LATER)).toThrowError();
  });
});
