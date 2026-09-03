import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { LocalGitCodingRuntimeProvider } from '../local-git-coding-runtime-provider';
import type { Workspace } from '../coding-runtime-provider';

// Real git subprocesses, not mocked — slower than vitest's 5s default,
// especially the first bootstrap-and-clone in each test.
vi.setConfig({ testTimeout: 30_000 });

/**
 * MILESTONE 16 REQUIRED TESTS: contract tests for the coding-runtime
 * provider — real git processes against a real, disposable local
 * repository (no network, no GitHub credentials needed) — plus the
 * command-allowlist and workspace-teardown negative tests §77 requires.
 */

const TIMEOUT_MS = 30_000;

async function freshRemotePath(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'pulseos-coding-test-remote-'));
  return join(dir, 'remote.git');
}

describe('LocalGitCodingRuntimeProvider', () => {
  let provider: LocalGitCodingRuntimeProvider;
  let workspace: Workspace | undefined;

  afterEach(async () => {
    if (workspace !== undefined) {
      await provider.teardownWorkspace(workspace).catch(() => {});
      workspace = undefined;
    }
  });

  it('bootstraps a local remote on first use, clones it, and creates the requested branch', async () => {
    provider = new LocalGitCodingRuntimeProvider();
    const remotePath = await freshRemotePath();

    workspace = await provider.provisionWorkspace({
      runId: 'run_1',
      cloneUrl: remotePath,
      baseBranch: 'main',
      branchName: 'pulseos/agent/run_1',
      timeoutMs: TIMEOUT_MS,
      secretsToRedact: [],
    });

    expect(existsSync(remotePath)).toBe(true);
    expect(existsSync(workspace.rootDir)).toBe(true);
    expect(workspace.branchName).toBe('pulseos/agent/run_1');
  });

  it('applies file changes, reports them in the diff, commits, and pushes — teardown then removes the workspace directory', async () => {
    provider = new LocalGitCodingRuntimeProvider();
    const remotePath = await freshRemotePath();

    workspace = await provider.provisionWorkspace({
      runId: 'run_2',
      cloneUrl: remotePath,
      baseBranch: 'main',
      branchName: 'pulseos/agent/run_2',
      timeoutMs: TIMEOUT_MS,
      secretsToRedact: [],
    });

    await provider.applyFileChanges(workspace, [
      { path: 'docs/agent-note.md', content: '# Agent note\n', changeType: 'ADDED' },
    ]);

    const diff = await provider.diff(workspace);
    expect(diff.changedFiles).toHaveLength(1);
    expect(diff.changedFiles[0]?.path).toBe('docs/agent-note.md');
    expect(diff.changedFiles[0]?.changeType).toBe('ADDED');
    expect(diff.changedFiles[0]?.insertions).toBeGreaterThan(0);

    const result = await provider.commitAndPush(workspace, 'docs: add agent note');
    expect(result.commitSha).toMatch(/^[0-9a-f]{40}$/);

    const workspaceDir = workspace.rootDir;
    await provider.teardownWorkspace(workspace);
    expect(existsSync(workspaceDir)).toBe(false);
    workspace = undefined;
  }, 30_000);

  it('refuses a command outside the allowlist without ever spawning it', async () => {
    provider = new LocalGitCodingRuntimeProvider();
    const remotePath = await freshRemotePath();

    workspace = await provider.provisionWorkspace({
      runId: 'run_3',
      cloneUrl: remotePath,
      baseBranch: 'main',
      branchName: 'pulseos/agent/run_3',
      timeoutMs: TIMEOUT_MS,
      secretsToRedact: [],
    });

    await expect(provider.runCommand(workspace, 'curl', ['http://example.com'])).rejects.toThrow(
      /not in the coding-runtime allowlist/,
    );
    await expect(provider.runCommand(workspace, 'rm', ['-rf', '.'])).rejects.toThrow(
      /not in the coding-runtime allowlist/,
    );
  });

  it('refuses an npm subcommand outside the allowlist (e.g. publish)', async () => {
    provider = new LocalGitCodingRuntimeProvider();
    const remotePath = await freshRemotePath();

    workspace = await provider.provisionWorkspace({
      runId: 'run_4',
      cloneUrl: remotePath,
      baseBranch: 'main',
      branchName: 'pulseos/agent/run_4',
      timeoutMs: TIMEOUT_MS,
      secretsToRedact: [],
    });

    await expect(provider.runCommand(workspace, 'npm', ['publish'])).rejects.toThrow(
      /not in the coding-runtime allowlist/,
    );
  });

  it('allows a real git command through', async () => {
    provider = new LocalGitCodingRuntimeProvider();
    const remotePath = await freshRemotePath();

    workspace = await provider.provisionWorkspace({
      runId: 'run_5',
      cloneUrl: remotePath,
      baseBranch: 'main',
      branchName: 'pulseos/agent/run_5',
      timeoutMs: TIMEOUT_MS,
      secretsToRedact: [],
    });

    const result = await provider.runCommand(workspace, 'git', ['status', '--short']);
    expect(result.exitCode).toBe(0);
    expect(result.timedOut).toBe(false);
  });

  it('kills a command that exceeds its timeout', async () => {
    provider = new LocalGitCodingRuntimeProvider();
    const remotePath = await freshRemotePath();

    workspace = await provider.provisionWorkspace({
      runId: 'run_6',
      cloneUrl: remotePath,
      baseBranch: 'main',
      branchName: 'pulseos/agent/run_6',
      timeoutMs: TIMEOUT_MS,
      secretsToRedact: [],
    });

    // git log with an absurdly slow-to-resolve pager-less follow on a huge
    // range is unreliable to force a hang portably; instead prove the
    // timeout mechanism itself against a workspace whose timeout is set to
    // effectively zero — any real command exceeds it.
    const instantTimeout: Workspace = { ...workspace, timeoutMs: 1 };
    const result = await provider.runCommand(instantTimeout, 'git', ['status']);
    expect(result.timedOut).toBe(true);
  }, 15_000);
});
