import { randomBytes } from 'node:crypto';

import { externalProviderError } from '@pulseos/shared';

/**
 * Atlassian OAuth 2.0 (3LO) helpers (§26).
 *
 * State (CSRF) validation itself happens at the route-handler layer, which
 * owns the request's cookies — these functions only build the URL and
 * exchange tokens. Real implementation, unverified live: this environment
 * has no registered Atlassian OAuth app to test the round trip against (see
 * `jira-cloud-service.ts`'s doc comment for the same caveat).
 */

const AUTHORIZE_URL = 'https://auth.atlassian.com/authorize';
const TOKEN_URL = 'https://auth.atlassian.com/oauth/token';
const ACCESSIBLE_RESOURCES_URL = 'https://api.atlassian.com/oauth/token/accessible-resources';

export const DEFAULT_JIRA_SCOPES = [
  'read:jira-work',
  'write:jira-work',
  'read:jira-user',
  'offline_access',
] as const;

export function generateOAuthState(): string {
  return randomBytes(24).toString('base64url');
}

export function buildJiraAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  scopes?: readonly string[];
}): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('audience', 'api.atlassian.com');
  url.searchParams.set('client_id', input.clientId);
  url.searchParams.set('scope', (input.scopes ?? DEFAULT_JIRA_SCOPES).join(' '));
  url.searchParams.set('redirect_uri', input.redirectUri);
  url.searchParams.set('state', input.state);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('prompt', 'consent');
  return url.toString();
}

export interface JiraTokenResult {
  readonly accessToken: string;
  readonly refreshToken: string | null;
  readonly expiresInSeconds: number;
}

interface TokenApiResponse {
  readonly access_token: string;
  readonly refresh_token?: string;
  readonly expires_in: number;
}

async function requestToken(body: Record<string, string>): Promise<JiraTokenResult> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');

    throw externalProviderError(`Jira token request failed: ${response.status}`, {
      code: 'jira.oauth_token_failed',
      details: { status: response.status, body: detail.slice(0, 500) },
    });
  }

  const json = (await response.json()) as TokenApiResponse;

  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? null,
    expiresInSeconds: json.expires_in,
  };
}

export function exchangeJiraAuthorizationCode(input: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
}): Promise<JiraTokenResult> {
  return requestToken({
    grant_type: 'authorization_code',
    client_id: input.clientId,
    client_secret: input.clientSecret,
    code: input.code,
    redirect_uri: input.redirectUri,
  });
}

export function refreshJiraAccessToken(input: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<JiraTokenResult> {
  return requestToken({
    grant_type: 'refresh_token',
    client_id: input.clientId,
    client_secret: input.clientSecret,
    refresh_token: input.refreshToken,
  });
}

export interface JiraAccessibleResource {
  readonly id: string;
  readonly url: string;
  readonly name: string;
  readonly scopes: readonly string[];
}

/** The connected site's cloudId — needed for `https://api.atlassian.com/ex/jira/{cloudId}/...` calls. */
export async function fetchJiraAccessibleResources(
  accessToken: string,
): Promise<readonly JiraAccessibleResource[]> {
  const response = await fetch(ACCESSIBLE_RESOURCES_URL, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  });

  if (!response.ok) {
    throw externalProviderError(`Failed to list accessible Jira sites: ${response.status}`, {
      code: 'jira.accessible_resources_failed',
      details: { status: response.status },
    });
  }

  return (await response.json()) as JiraAccessibleResource[];
}
