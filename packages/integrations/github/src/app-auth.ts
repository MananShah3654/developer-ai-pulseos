import { createSign } from 'node:crypto';

import { externalProviderError } from '@pulseos/shared';

/**
 * GitHub App authentication (§28) — a hand-rolled RS256 JWT signer via
 * `node:crypto` rather than a `jsonwebtoken` dependency, since nothing else
 * in this repo needs a general-purpose JWT library and the format here is
 * three lines of base64url plus one signature (AGENT_PROTOCOL.md: don't add
 * a dependency for what's already this small and well-defined).
 *
 * Real, working code — unverified live: this environment has no registered
 * GitHub App, so `GITHUB_APP_ID`/`GITHUB_APP_PRIVATE_KEY` are unset and
 * `select-github-service.ts` never constructs `GitHubAppService`. Same
 * category as `JiraCloudService`/`AnthropicProvider`.
 */

function base64url(input: Buffer | string): string {
  const buffer = typeof input === 'string' ? Buffer.from(input) : input;
  return buffer.toString('base64url');
}

/** A short-lived JWT identifying the App itself — good for at most 10 minutes per GitHub's own limit. */
export function buildGitHubAppJwt(
  appId: string,
  privateKeyPem: string,
  now: Date = new Date(),
): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));

  const nowSeconds = Math.floor(now.getTime() / 1000);
  const payload = base64url(
    JSON.stringify({
      // Backdated by 60s: GitHub rejects a JWT issued in the future, and
      // clocks between this process and GitHub's are never perfectly synced.
      iat: nowSeconds - 60,
      exp: nowSeconds + 600,
      iss: appId,
    }),
  );

  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();

  const signature = base64url(signer.sign(privateKeyPem));

  return `${header}.${payload}.${signature}`;
}

export interface InstallationToken {
  readonly token: string;
  readonly expiresAt: Date;
}

export interface InstallationTokenScope {
  /** Narrows the token to specific repositories by name (not full_name) — GitHub's own `repositories` field. Omit for every repository the installation covers. */
  readonly repositories?: readonly string[];
  /** Narrows the token's permissions below what the installation itself has — e.g. `{ contents: 'write', pull_requests: 'write' }` for a Developer Agent run, which never needs `administration` or `secrets`. */
  readonly permissions?: Readonly<Record<string, string>>;
}

/**
 * Exchanges the App JWT for a short-lived (1h) token scoped to one
 * installation — and, when `scope` is given, further narrowed to specific
 * repositories/permissions (§77, Milestone 16: "mint short-lived,
 * least-privilege repository credentials for the specific assignment").
 */
export async function exchangeForInstallationToken(
  appId: string,
  privateKeyPem: string,
  installationId: string,
  scope?: InstallationTokenScope,
): Promise<InstallationToken> {
  const jwt = buildGitHubAppJwt(appId, privateKeyPem);

  const body =
    scope === undefined
      ? undefined
      : JSON.stringify({
          ...(scope.repositories !== undefined ? { repositories: scope.repositories } : {}),
          ...(scope.permissions !== undefined ? { permissions: scope.permissions } : {}),
        });

  const response = await fetch(
    `https://api.github.com/app/installations/${installationId}/access_tokens`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body } : {}),
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');

    throw externalProviderError(
      `Failed to exchange GitHub App installation token: ${response.status}`,
      {
        code: 'github.installation_token_failed',
        details: { status: response.status, body: detail.slice(0, 500) },
      },
    );
  }

  const json = (await response.json()) as { token: string; expires_at: string };

  return { token: json.token, expiresAt: new Date(json.expires_at) };
}

/**
 * Revokes an installation token immediately, before its natural 1h
 * expiry — the workspace-teardown half of "mint short-lived,
 * least-privilege repository credentials" (§77). A best-effort call: a
 * token that has already expired or was never used still gets an
 * attempted revoke, and a failure here is logged by the caller, never
 * thrown, since teardown must still proceed either way.
 */
export async function revokeInstallationToken(token: string): Promise<boolean> {
  const response = await fetch('https://api.github.com/installation/token', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });

  return response.ok;
}

/**
 * Where a user installs the App on their repositories — GitHub, not this
 * app, drives the rest of the flow. `state` comes back verbatim on the
 * install callback (`?installation_id=...&state=...`), which is how the
 * callback route knows which organization initiated the install.
 */
export function buildGitHubAppInstallUrl(appSlug: string, state: string): string {
  const url = new URL(`https://github.com/apps/${appSlug}/installations/new`);
  url.searchParams.set('state', state);
  return url.toString();
}
