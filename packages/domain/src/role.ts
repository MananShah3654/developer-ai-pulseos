/** Initial role set (§9). Roles are coarse; permissions are the fine grain. */
export const ROLES = ['OWNER', 'PRODUCT_OWNER', 'MANAGER', 'DEVELOPER', 'QA', 'CLIENT'] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
