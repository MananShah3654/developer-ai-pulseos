import { describe, expect, it } from 'vitest';

import { createKnowledgeItem, isKnowledgeItemType, refreshKnowledgeItem } from '../knowledge-item';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const LATER = new Date('2026-01-01T00:10:00.000Z');

function baseItem() {
  return createKnowledgeItem({
    id: 'knowitem_1',
    organizationId: 'org_1',
    projectId: 'proj_1',
    integrationAccountId: 'integ_1',
    type: 'CONFLUENCE_PAGE',
    externalId: 'page_1',
    title: 'Refund API design',
    excerpt: 'Covers DEMO-42 refund handling.',
    sourceUpdatedAt: NOW,
    now: NOW,
  });
}

describe('createKnowledgeItem', () => {
  it('normalizes source content with syncedAt set', () => {
    const item = baseItem();
    expect(item.type).toBe('CONFLUENCE_PAGE');
    expect(item.syncedAt).toEqual(NOW);
    expect(item.url).toBeNull();
  });

  it('truncates an excessively long excerpt', () => {
    const item = createKnowledgeItem({
      id: 'knowitem_2',
      organizationId: 'org_1',
      projectId: 'proj_1',
      integrationAccountId: 'integ_1',
      type: 'SLACK_MESSAGE',
      externalId: 'msg_1',
      title: '#eng @ 123',
      excerpt: 'x'.repeat(3000),
      sourceUpdatedAt: NOW,
      now: NOW,
    });
    expect(item.excerpt.length).toBeLessThan(2100);
    expect(item.excerpt.endsWith('…')).toBe(true);
  });
});

describe('refreshKnowledgeItem', () => {
  it('updates content and syncedAt on resync, keeping identity', () => {
    const item = baseItem();
    const refreshed = refreshKnowledgeItem(
      item,
      { title: 'Refund API design (updated)', excerpt: 'Now mentions DEMO-42 and DEMO-43.', sourceUpdatedAt: LATER },
      LATER,
    );

    expect(refreshed.id).toBe(item.id);
    expect(refreshed.title).toBe('Refund API design (updated)');
    expect(refreshed.syncedAt).toEqual(LATER);
    expect(refreshed.createdAt).toEqual(NOW);
  });
});

describe('isKnowledgeItemType', () => {
  it('accepts declared types, rejects everything else', () => {
    expect(isKnowledgeItemType('CONFLUENCE_PAGE')).toBe(true);
    expect(isKnowledgeItemType('SLACK_MESSAGE')).toBe(true);
    expect(isKnowledgeItemType('TEAMS_MESSAGE')).toBe(false);
    expect(isKnowledgeItemType(null)).toBe(false);
  });
});
