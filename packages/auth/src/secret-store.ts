import { notFoundError } from '@pulseos/shared';

/**
 * Secret storage abstraction (§53).
 *
 * Firestore stores only a *reference* to a secret, never the secret itself.
 * Integration credentials are resolved through this port at the moment they
 * are used, so a database dump contains no usable credentials.
 *
 * Production target is Google Secret Manager (Milestone 12). Local development
 * reads from the environment, which is why `EnvSecretStore` refuses to write:
 * a silent no-op write would let code appear to rotate a secret that never
 * changed.
 */
export interface SecretStore {
  get(ref: string): Promise<string>;
  set(ref: string, value: string): Promise<void>;
  delete(ref: string): Promise<void>;
}

/** `jira/acme/client_secret` -> `SECRET_JIRA_ACME_CLIENT_SECRET`. */
export function envVarNameForRef(ref: string): string {
  return `SECRET_${ref.toUpperCase().replaceAll(/[^A-Z0-9]+/g, '_')}`;
}

export class EnvSecretStore implements SecretStore {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  async get(ref: string): Promise<string> {
    const value = this.env[envVarNameForRef(ref)];

    if (value === undefined || value.length === 0) {
      // The ref is safe to log; the value never is.
      throw notFoundError(`No secret configured for ref ${ref}`, {
        code: 'secret.not_found',
        details: { ref, envVar: envVarNameForRef(ref) },
      });
    }

    return value;
  }

  async set(ref: string): Promise<void> {
    throw new Error(
      `EnvSecretStore cannot write secrets (ref ${ref}). Set ${envVarNameForRef(ref)} in the environment, or use Secret Manager.`,
    );
  }

  async delete(ref: string): Promise<void> {
    throw new Error(
      `EnvSecretStore cannot delete secrets (ref ${ref}). Remove ${envVarNameForRef(ref)} from the environment.`,
    );
  }
}
