/**
 * The permission vocabulary (§9).
 *
 * Authorization is expressed in permissions, never in role comparisons.
 * Adding a role must not require editing call sites — only the matrix in
 * `role-permissions.ts`.
 */
export const PERMISSIONS = [
  'organization.read',
  'organization.manage',
  'members.read',
  'members.manage',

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

  // AI workforce definitions (§74, Milestone 13).
  'agent.read',
  'agent.manage',

  // Goal planning and delegation (§75, Milestone 14).
  'goal.read',
  'goal.manage',

  // Knowledge and communication connectors (§79, Milestone 18).
  'knowledge.read',
  'knowledge.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}
