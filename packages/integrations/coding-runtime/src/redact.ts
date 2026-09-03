/**
 * Secret redaction (§77 security considerations: "block secret exfiltration
 * and redact secrets from prompts, logs, diffs, and artifacts"). Defense in
 * depth on top of environment stripping (`local-git-coding-runtime-provider.ts`
 * never hands the child process a real secret to begin with) — this catches
 * a secret that reached output some other way, e.g. embedded in a cloned
 * repository's own history or a command's argv echoed back.
 */

const GENERIC_SECRET_PATTERNS: readonly RegExp[] = [
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /sk-[A-Za-z0-9]{20,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];

const REDACTED = '[REDACTED]';

export function redactSecrets(text: string, knownSecrets: readonly string[]): string {
  let result = text;

  for (const secret of knownSecrets) {
    if (secret.length < 6) continue; // too short to safely treat as a secret marker
    result = result.split(secret).join(REDACTED);
  }

  for (const pattern of GENERIC_SECRET_PATTERNS) {
    result = result.replace(pattern, REDACTED);
  }

  return result;
}

export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}\n...[truncated ${text.length - maxLength} chars]`;
}

/** The security-scan step (§77): does this proposed file content contain something secret-shaped before it's ever written to disk or committed? */
export function containsLikelySecret(text: string): boolean {
  return GENERIC_SECRET_PATTERNS.some((pattern) => new RegExp(pattern.source, pattern.flags).test(text));
}
