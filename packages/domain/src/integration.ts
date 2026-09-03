import { conflictError } from '@pulseos/shared';

/**
 * `IntegrationAccount` (§10, §26, §28, §53) — one org's connection to an
 * external provider (Jira, GitHub).
 *
 * Only *references* to secrets are stored here, never token values (§53):
 * `accessTokenRef`/`refreshTokenRef` are `SecretStore` refs, resolved at the
 * moment a call is made. A document dump of this entity contains nothing a
 * Jira or GitHub session could be resumed with.
 *
 * `mock: true` marks a connection made without real credentials — the
 * "leave blank to run the labelled mock adapter instead" path from
 * `.env.example`. It must never be mistaken for a real connection in the UI.
 */

/**
 * §79, Milestone 18: adapters exist today only for `CONFLUENCE` and
 * `SLACK` (the first knowledge and first communication connector, per
 * the milestone's own exit condition — "at least one" of each, not all
 * six). `TEAMS`/`LOOM`/`OUTLOOK`/`GMAIL` are declared so the vocabulary
 * doesn't need a breaking change when a future milestone adds them, the
 * same reasoning `WORK_RELATION_TYPES` already reserves slots for
 * `BLOCKS`/`DEPLOYED_AS`/`CAUSED` — no `IntegrationAccount` for any of
 * the four can exist yet; nothing routes to them.
 */
export const INTEGRATION_PROVIDERS = [
  'JIRA',
  'GITHUB',
  'CONFLUENCE',
  'SLACK',
  'TEAMS',
  'LOOM',
  'OUTLOOK',
  'GMAIL',
] as const;
export type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number];

export function isIntegrationProvider(value: unknown): value is IntegrationProvider {
  return typeof value === 'string' && (INTEGRATION_PROVIDERS as readonly string[]).includes(value);
}

export const INTEGRATION_STATUSES = ['CONNECTED', 'DISCONNECTED', 'ERROR'] as const;
export type IntegrationStatus = (typeof INTEGRATION_STATUSES)[number];

export interface IntegrationAccount {
  readonly id: string;
  readonly organizationId: string;
  readonly provider: IntegrationProvider;

  readonly status: IntegrationStatus;
  readonly mock: boolean;

  /** e.g. `https://acme.atlassian.net` — never contains credentials. */
  readonly baseUrl: string;
  readonly cloudId: string | null;
  readonly scopes: readonly string[];

  readonly accessTokenRef: string | null;
  readonly refreshTokenRef: string | null;
  readonly tokenExpiresAt: Date | null;

  readonly connectedByUserId: string;
  readonly connectedAt: Date;
  readonly errorMessage: string | null;

  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface ConnectIntegrationInput {
  id: string;
  organizationId: string;
  provider: IntegrationProvider;
  mock: boolean;
  baseUrl: string;
  cloudId?: string | null;
  scopes?: readonly string[];
  accessTokenRef?: string | null;
  refreshTokenRef?: string | null;
  tokenExpiresAt?: Date | null;
  connectedByUserId: string;
  now: Date;
}

export function connectIntegration({
  id,
  organizationId,
  provider,
  mock,
  baseUrl,
  cloudId = null,
  scopes = [],
  accessTokenRef = null,
  refreshTokenRef = null,
  tokenExpiresAt = null,
  connectedByUserId,
  now,
}: ConnectIntegrationInput): IntegrationAccount {
  return {
    id,
    organizationId,
    provider,
    status: 'CONNECTED',
    mock,
    baseUrl,
    cloudId,
    scopes,
    accessTokenRef,
    refreshTokenRef,
    tokenExpiresAt,
    connectedByUserId,
    connectedAt: now,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function disconnectIntegration(account: IntegrationAccount, now: Date): IntegrationAccount {
  if (account.status === 'DISCONNECTED') return account;

  return {
    ...account,
    status: 'DISCONNECTED',
    accessTokenRef: null,
    refreshTokenRef: null,
    updatedAt: now,
  };
}

export function markIntegrationError(
  account: IntegrationAccount,
  errorMessage: string,
  now: Date,
): IntegrationAccount {
  return { ...account, status: 'ERROR', errorMessage, updatedAt: now };
}

export function refreshIntegrationToken(
  account: IntegrationAccount,
  accessTokenRef: string,
  tokenExpiresAt: Date,
  now: Date,
): IntegrationAccount {
  if (account.status === 'DISCONNECTED') {
    throw conflictError(`Integration ${account.id} is disconnected`, {
      code: 'integration.disconnected',
      details: { integrationAccountId: account.id },
    });
  }

  return {
    ...account,
    status: 'CONNECTED',
    accessTokenRef,
    tokenExpiresAt,
    errorMessage: null,
    updatedAt: now,
  };
}
