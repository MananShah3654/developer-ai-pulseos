/**
 * `CodingRuntimeProvider` (§77, Milestone 16) — the abstraction a Developer
 * Agent assignment executes against: provision an isolated, task-scoped
 * workspace, run only allowlisted commands inside it, apply file changes,
 * summarize the diff, commit and push, then tear everything down.
 *
 * PulseOS supervises an existing coding runtime rather than building a
 * coding model (the milestone's own framing) — the actual code content
 * comes from `@pulseos/ai`'s `proposeCodePlan` (an `AIModelProvider` call,
 * same honest-floor-then-refine pattern as every other orchestrator here);
 * this package only owns getting that content safely onto disk, validated,
 * and pushed.
 */

export interface ProvisionWorkspaceInput {
  readonly runId: string;
  /** An authenticated `https://x-access-token:<token>@host/owner/repo.git` URL for a real remote, or a local path/`file://` URL in tests — never persisted, never logged. */
  readonly cloneUrl: string;
  readonly baseBranch: string;
  readonly branchName: string;
  readonly timeoutMs: number;
  /** Values to strip from every captured command output before it leaves this package — the minted credential above, primarily. */
  readonly secretsToRedact: readonly string[];
}

export interface Workspace {
  readonly runId: string;
  readonly rootDir: string;
  readonly branchName: string;
  readonly baseBranch: string;
  readonly timeoutMs: number;
  readonly secretsToRedact: readonly string[];
}

export interface CommandResult {
  readonly command: string;
  readonly args: readonly string[];
  readonly exitCode: number | null;
  readonly durationMs: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
}

export const CHANGE_TYPES = ['ADDED', 'MODIFIED', 'DELETED'] as const;
export type FileChangeType = (typeof CHANGE_TYPES)[number];

export interface FileChange {
  readonly path: string;
  readonly content: string | null;
  readonly changeType: FileChangeType;
}

export interface ChangedFileStat {
  readonly path: string;
  readonly changeType: FileChangeType;
  readonly insertions: number;
  readonly deletions: number;
}

export interface DiffResult {
  readonly changedFiles: readonly ChangedFileStat[];
  readonly summary: string;
}

export interface CommitAndPushResult {
  readonly commitSha: string;
}

/**
 * Every binary this runtime will ever execute, and — for `npm` — which
 * subcommands. Enforced inside `runCommand`, not left to the caller,
 * because the caller's own instructions ultimately trace back to an
 * `AIModelProvider` response (repository content and model output are both
 * untrusted input, §77 security considerations).
 */
/**
 * Deliberately no `node` entry: `node -e <script>` would let any caller run
 * arbitrary JavaScript with this workspace's file/network access, an
 * unrestricted escape hatch around every other restriction here. Nothing
 * in this milestone's executor needs raw `node` — `npm test`/`npm run
 * lint`/`npm ci` already cover what a validation step needs, and npm's own
 * script execution stays scoped to whatever the cloned repository's
 * `package.json` actually defines.
 */
export const ALLOWED_COMMANDS: Readonly<Record<string, readonly string[] | null>> = {
  git: null,
  npm: ['ci', 'install', 'run', 'test'],
};

export interface CodingRuntimeProvider {
  readonly name: string;
  provisionWorkspace(input: ProvisionWorkspaceInput): Promise<Workspace>;
  /** Throws a policy error for anything outside `ALLOWED_COMMANDS` — never silently drops a step. */
  runCommand(
    workspace: Workspace,
    command: string,
    args: readonly string[],
  ): Promise<CommandResult>;
  applyFileChanges(workspace: Workspace, changes: readonly FileChange[]): Promise<void>;
  diff(workspace: Workspace): Promise<DiffResult>;
  commitAndPush(workspace: Workspace, commitMessage: string): Promise<CommitAndPushResult>;
  teardownWorkspace(workspace: Workspace): Promise<void>;
}
