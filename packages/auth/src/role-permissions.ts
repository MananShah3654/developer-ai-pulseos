import type { Role } from '@pulseos/domain';

import { PERMISSIONS, type Permission } from './permission';

/**
 * Role → permission matrix.
 *
 * This table is the single place where "what a role may do" is decided.
 * Milestone 1 defines the initial set; later milestones extend it as the
 * corresponding features land.
 */
const MATRIX: Record<Role, readonly Permission[]> = {
  // Full control, including destructive and billing-adjacent operations.
  OWNER: PERMISSIONS,

  PRODUCT_OWNER: [
    'organization.read',
    'members.read',
    'project.read',
    'project.create',
    'project.manage',
    'work.read',
    'work.create',
    'work.assign',
    'work.change_priority',
    'work.change_status',
    'requirement.read',
    'requirement.manage',
    'jira.read',
    'jira.write',
    'github.read',
    'meeting.upload',
    'meeting.read',
    'ai.query',
    'ai.execute',
    'approval.review',
    'agent.read',
    'agent.manage',
    'goal.read',
    'goal.manage',
    'knowledge.read',
    'knowledge.manage',
  ],

  MANAGER: [
    'organization.read',
    'members.read',
    'project.read',
    'project.create',
    'project.manage',
    'work.read',
    'work.create',
    'work.assign',
    'work.change_priority',
    'work.change_status',
    'requirement.read',
    'requirement.manage',
    'jira.read',
    'jira.write',
    'github.read',
    'meeting.upload',
    'meeting.read',
    'ai.query',
    'ai.execute',
    'approval.review',
    'audit.read',
    'agent.read',
    'agent.manage',
    'goal.read',
    'goal.manage',
    'knowledge.read',
    'knowledge.manage',
  ],

  DEVELOPER: [
    'organization.read',
    'members.read',
    'project.read',
    'work.read',
    'work.create',
    'work.change_status',
    'requirement.read',
    'jira.read',
    'github.read',
    'meeting.read',
    'ai.query',
    'agent.read',
    'goal.read',
    'knowledge.read',
  ],

  QA: [
    'organization.read',
    'members.read',
    'project.read',
    'work.read',
    'work.create',
    'work.change_status',
    'requirement.read',
    'jira.read',
    'github.read',
    'meeting.read',
    // Reused for screenshot evidence on a bug report (Milestone 11, §35),
    // same reasoning as `document-service.ts`: a screenshot is "evidence
    // brought into the system," the same category `meeting.upload` already
    // gates, not a reason to invent a new permission. An authorization-matrix
    // change — requires human review before merge (AGENT_PROTOCOL.md).
    'meeting.upload',
    'ai.query',
    'agent.read',
    'goal.read',
    'knowledge.read',
  ],

  // External participant (§2.6). Deliberately cannot see the member list,
  // integration data, or anything that would expose internal execution.
  CLIENT: ['organization.read', 'project.read', 'work.read', 'requirement.read', 'meeting.read'],
};

export function permissionsForRole(role: Role): readonly Permission[] {
  return MATRIX[role];
}

export function permissionsForRoles(roles: readonly Role[]): ReadonlySet<Permission> {
  const granted = new Set<Permission>();

  for (const role of roles) {
    for (const permission of MATRIX[role]) {
      granted.add(permission);
    }
  }

  return granted;
}
