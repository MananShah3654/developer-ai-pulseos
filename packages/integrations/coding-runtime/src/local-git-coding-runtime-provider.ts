import * as child_process from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { authorizationError, conflictError } from '@pulseos/shared';

import {
  ALLOWED_COMMANDS,
  type ChangedFileStat,
  type CodingRuntimeProvider,
  type CommandResult,
  type CommitAndPushResult,
  type DiffResult,
  type FileChange,
  type FileChangeType,
  type ProvisionWorkspaceInput,
  type Workspace,
} from './coding-runtime-provider';
import { redactSecrets, truncate } from './redact';

/**
 * The one real, functioning `CodingRuntimeProvider` (§77) — no external
 * coding-runtime vendor is named anywhere in the architecture or
 * `.env.example`, so (same reasoning as `MockTranscriptionProvider`,
 * Milestone 9) building a "real" adapter against an unrequested SaaS would
 * be inventing an integration, not filling a scaffolded one. This is real
 * code that genuinely runs here: a real git clone/branch/commit/push
 * against whatever remote it's given (a `file://` bare repo in tests, a
 * real GitHub App-authenticated HTTPS URL in production).
 *
 * Isolation is process-level, not container/VM-level: a scoped temp
 * directory, a strict command allowlist, a stripped environment, and a
 * wall-clock timeout — real, enforced, and testable — but not the
 * filesystem/CPU/network namespacing a container runtime (gVisor, Firecracker,
 * plain Docker) would give. No such runtime is available in this
 * environment (the same class of gap as "no Java runtime," "no GCP
 * credentials"), documented here rather than silently assumed away.
 */

const MAX_CAPTURE_CHARS = 200_000;
const MAX_PREVIEW_CHARS = 8_000;

/** Only what git/node/npm actually need to run — everything else (API keys, webhook secrets, credentials) is simply absent from the child's environment, not merely unused. */
function minimalEnv(): NodeJS.ProcessEnv {
  const allowedNames = [
    'NODE_ENV',
    'PATH',
    'Path',
    'SystemRoot',
    'PATHEXT',
    'COMSPEC',
    'TEMP',
    'TMP',
    'APPDATA',
    'LOCALAPPDATA',
    'HOME',
    'USERPROFILE',
    'HOMEDRIVE',
    'HOMEPATH',
  ];

  const env: Record<string, string> = {};
  for (const name of allowedNames) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }

  // git needs an identity to create a commit; this is not a secret.
  env['GIT_AUTHOR_NAME'] = 'PulseOS Developer Agent';
  env['GIT_AUTHOR_EMAIL'] = 'developer-agent@pulseos.local';
  env['GIT_COMMITTER_NAME'] = 'PulseOS Developer Agent';
  env['GIT_COMMITTER_EMAIL'] = 'developer-agent@pulseos.local';

  // NODE_ENV is required by a downstream consumer's NodeJS.ProcessEnv
  // augmentation (Next.js) — always real, never a secret, so passing it
  // through doesn't compromise the stripping this function exists for.
  env['NODE_ENV'] = process.env['NODE_ENV'] ?? 'production';

  return env as NodeJS.ProcessEnv;
}

function resolveExecutable(command: string): { readonly file: string; readonly useShell: boolean } {
  // npm ships as npm.cmd on Windows; Node's spawn cannot exec a .cmd
  // directly without a shell. Scoped to this one binary only — git and
  // node are real executables on every platform this runs on.
  if (command === 'npm' && process.platform === 'win32') {
    return { file: 'npm.cmd', useShell: true };
  }
  return { file: command, useShell: false };
}

function assertAllowed(command: string, args: readonly string[]): void {
  if (!Object.hasOwn(ALLOWED_COMMANDS, command)) {
    throw authorizationError(`Command "${command}" is not in the coding-runtime allowlist`, {
      code: 'coding_runtime.command_not_allowed',
      details: { command },
    });
  }

  const allowedSubcommands = ALLOWED_COMMANDS[command] ?? null;
  if (allowedSubcommands !== null && !allowedSubcommands.includes(args[0] ?? '')) {
    throw authorizationError(`"${command} ${args[0] ?? ''}" is not in the coding-runtime allowlist`, {
      code: 'coding_runtime.subcommand_not_allowed',
      details: { command, subcommand: args[0] ?? null },
    });
  }
}

function spawnCaptured(
  command: string,
  args: readonly string[],
  opts: { cwd: string; timeoutMs: number; secretsToRedact: readonly string[] },
): Promise<CommandResult> {
  const { file, useShell } = resolveExecutable(command);
  const startedAt = Date.now();

  return new Promise((resolve) => {
    // `file` here is always a system binary resolved via PATH ('git',
    // 'npm'/'npm.cmd') — never a project file — so Turbopack's static
    // tracer has nothing real to trace; without this it conservatively
    // bundles the entire project into the standalone output (a real
    // deployment-size risk, not just a lint nit).
    const child = child_process.spawn(/*turbopackIgnore: true*/ file, [...args], {
      cwd: opts.cwd,
      env: minimalEnv(),
      shell: useShell,
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, opts.timeoutMs);

    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_CAPTURE_CHARS) stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_CAPTURE_CHARS) stderr += chunk.toString('utf8');
    });

    child.on('close', (exitCode) => {
      clearTimeout(timer);
      resolve({
        command,
        args,
        exitCode,
        durationMs: Date.now() - startedAt,
        stdout: redactSecrets(stdout, opts.secretsToRedact),
        stderr: redactSecrets(stderr, opts.secretsToRedact),
        timedOut,
      });
    });

    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({
        command,
        args,
        exitCode: null,
        durationMs: Date.now() - startedAt,
        stdout: redactSecrets(stdout, opts.secretsToRedact),
        stderr: redactSecrets(`${stderr}\n${error.message}`, opts.secretsToRedact),
        timedOut,
      });
    });
  });
}

/** Internal git calls this provider makes itself (clone, checkout, add, commit, push) — always allowed, still timed and redacted the same way. */
async function execGit(workspace: Workspace, args: readonly string[]): Promise<CommandResult> {
  return spawnCaptured('git', args, {
    cwd: workspace.rootDir,
    timeoutMs: workspace.timeoutMs,
    secretsToRedact: workspace.secretsToRedact,
  });
}

/**
 * No named external coding-runtime vendor exists here, and this
 * environment has no real GitHub App credentials either (§77's own doc
 * comment) — so a `cloneUrl` that isn't a real `http(s)://` remote is
 * treated as a local bare-repository path and bootstrapped on first use
 * (an initial commit on `baseBranch`, nothing else), the same
 * "genuinely-working local stand-in" reasoning `LocalDiskObjectStorage`
 * already applies to GCS. A real deployment always passes a real
 * `https://x-access-token:<token>@github.com/owner/repo.git` URL, which
 * never reaches this path.
 */
async function ensureLocalRemoteExists(remotePath: string, baseBranch: string, timeoutMs: number): Promise<void> {
  if (remotePath.startsWith('http://') || remotePath.startsWith('https://')) return;
  if (existsSync(remotePath)) return;

  await mkdir(remotePath, { recursive: true });
  const bareInit = await spawnCaptured('git', ['init', '--bare', '--initial-branch', baseBranch, remotePath], {
    cwd: remotePath,
    timeoutMs,
    secretsToRedact: [],
  });
  if (bareInit.exitCode !== 0) {
    throw conflictError(`Failed to bootstrap local git remote at ${remotePath}: ${bareInit.stderr}`, {
      code: 'coding_runtime.local_remote_bootstrap_failed',
    });
  }

  const scratch = await mkdtemp(join(tmpdir(), 'pulseos-coding-bootstrap-'));
  const scratchWorkspace: Workspace = {
    runId: 'bootstrap',
    rootDir: scratch,
    branchName: baseBranch,
    baseBranch,
    timeoutMs,
    secretsToRedact: [],
  };

  await execGit(scratchWorkspace, ['init', '--initial-branch', baseBranch]);
  await writeFile(join(scratch, 'README.md'), '# PulseOS demo repository\n', 'utf8');
  await execGit(scratchWorkspace, ['add', '-A']);
  await execGit(scratchWorkspace, ['commit', '-m', 'Initial commit']);
  await execGit(scratchWorkspace, ['remote', 'add', 'origin', remotePath]);
  await execGit(scratchWorkspace, ['push', 'origin', baseBranch]);
  await rm(scratch, { recursive: true, force: true });
}

function statusCodeToChangeType(code: string): FileChangeType {
  if (code.startsWith('A')) return 'ADDED';
  if (code.startsWith('D')) return 'DELETED';
  return 'MODIFIED';
}

export class LocalGitCodingRuntimeProvider implements CodingRuntimeProvider {
  readonly name = 'local-git';

  async provisionWorkspace(input: ProvisionWorkspaceInput): Promise<Workspace> {
    await ensureLocalRemoteExists(input.cloneUrl, input.baseBranch, input.timeoutMs);

    const root = await mkdtemp(join(tmpdir(), 'pulseos-coding-'));

    const workspace: Workspace = {
      runId: input.runId,
      rootDir: root,
      branchName: input.branchName,
      baseBranch: input.baseBranch,
      timeoutMs: input.timeoutMs,
      secretsToRedact: input.secretsToRedact,
    };

    const clone = await execGit(workspace, [
      'clone',
      '--branch',
      input.baseBranch,
      '--single-branch',
      input.cloneUrl,
      '.',
    ]);
    if (clone.exitCode !== 0) {
      throw conflictError(`Failed to provision workspace for run ${input.runId}: ${clone.stderr}`, {
        code: 'coding_runtime.clone_failed',
        details: { runId: input.runId },
      });
    }

    const branch = await execGit(workspace, ['checkout', '-b', input.branchName]);
    if (branch.exitCode !== 0) {
      throw conflictError(`Failed to create branch "${input.branchName}": ${branch.stderr}`, {
        code: 'coding_runtime.branch_failed',
        details: { runId: input.runId, branchName: input.branchName },
      });
    }

    return workspace;
  }

  async runCommand(workspace: Workspace, command: string, args: readonly string[]): Promise<CommandResult> {
    assertAllowed(command, args);
    return spawnCaptured(command, args, {
      cwd: workspace.rootDir,
      timeoutMs: workspace.timeoutMs,
      secretsToRedact: workspace.secretsToRedact,
    });
  }

  async applyFileChanges(workspace: Workspace, changes: readonly FileChange[]): Promise<void> {
    for (const change of changes) {
      const target = join(workspace.rootDir, change.path);

      if (change.changeType === 'DELETED') {
        await rm(target, { force: true });
        continue;
      }

      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, change.content ?? '', 'utf8');
    }
  }

  async diff(workspace: Workspace): Promise<DiffResult> {
    await execGit(workspace, ['add', '-A']);

    const numstat = await execGit(workspace, ['diff', '--cached', '--numstat']);
    const status = await execGit(workspace, ['status', '--short']);

    const statusByPath = new Map<string, FileChangeType>();
    for (const line of status.stdout.split('\n')) {
      const trimmed = line.trim();
      if (trimmed.length === 0) continue;
      const [code, ...pathParts] = trimmed.split(/\s+/);
      if (code === undefined) continue;
      statusByPath.set(pathParts.join(' '), statusCodeToChangeType(code));
    }

    const changedFiles: ChangedFileStat[] = [];
    for (const line of numstat.stdout.split('\n')) {
      if (line.trim().length === 0) continue;
      const [insertions, deletions, path] = line.split('\t');
      if (path === undefined) continue;

      changedFiles.push({
        path,
        changeType: statusByPath.get(path) ?? 'MODIFIED',
        insertions: insertions === '-' ? 0 : Number(insertions),
        deletions: deletions === '-' ? 0 : Number(deletions),
      });
    }

    const summary =
      changedFiles.length === 0
        ? 'No changes.'
        : changedFiles
            .map((file) => `${file.changeType} ${file.path} (+${file.insertions}/-${file.deletions})`)
            .join('\n');

    return { changedFiles, summary: truncate(summary, MAX_PREVIEW_CHARS) };
  }

  async commitAndPush(workspace: Workspace, commitMessage: string): Promise<CommitAndPushResult> {
    const commit = await execGit(workspace, ['commit', '-m', commitMessage]);
    if (commit.exitCode !== 0) {
      throw conflictError(`Commit failed for run ${workspace.runId}: ${commit.stderr}`, {
        code: 'coding_runtime.commit_failed',
        details: { runId: workspace.runId },
      });
    }

    const push = await execGit(workspace, ['push', '--set-upstream', 'origin', workspace.branchName]);
    if (push.exitCode !== 0) {
      throw conflictError(`Push failed for run ${workspace.runId}: ${push.stderr}`, {
        code: 'coding_runtime.push_failed',
        details: { runId: workspace.runId },
      });
    }

    const revParse = await execGit(workspace, ['rev-parse', 'HEAD']);
    return { commitSha: revParse.stdout.trim() };
  }

  async teardownWorkspace(workspace: Workspace): Promise<void> {
    await rm(workspace.rootDir, { recursive: true, force: true });
  }
}
