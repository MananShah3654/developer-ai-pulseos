import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { CodeChangePlan } from '@pulseos/ai';
import {
  addExternalLink,
  completeAgentRun,
  createAuditLogEntry,
  createPullRequestSnapshot,
  proposePullRequestForCodingRun,
  recordChangedFiles,
  recordCodingRunStep,
  requestApproval,
  requestCodingRunApproval,
  transitionCodingRun,
} from '@pulseos/domain';
import {
  exchangeForInstallationToken,
  getGitHubService,
  revokeInstallationToken,
} from '@pulseos/integrations-github';
import type { PullRequest } from '@pulseos/integrations-github';
import type { IntegrationAccount } from '@pulseos/domain';
import { containsLikelySecret } from '@pulseos/integrations-coding-runtime';
import type { CommandResult } from '@pulseos/integrations-coding-runtime';
import { AppError } from '@pulseos/shared';

import type { AgentJobExecutor, AgentJobRuntimeDeps, ExecutorOutcome } from './agent-job-runtime';

export const CODING_ASSIGNMENT_JOB_TYPE = 'codingAssignment.execute';

const WORKSPACE_TIMEOUT_MS = 2 * 60 * 1000;
const MAX_STEP_PREVIEW = 4_000;

interface GitHubAppConfig {
  readonly appId: string;
  readonly privateKeyPem: string;
}

function readGitHubAppConfig(): GitHubAppConfig | null {
  const appId = process.env['GITHUB_APP_ID'];
  const privateKey = process.env['GITHUB_APP_PRIVATE_KEY'];
  return appId !== undefined && privateKey !== undefined ? { appId, privateKeyPem: privateKey } : null;
}

/** The same real/mock gate `getGitHubService` uses internally — kept in sync here so credential minting and the PR-creation call agree on which mode is active. */
function isRealGitHubConnection(account: IntegrationAccount | null, config: GitHubAppConfig | null): boolean {
  return account !== null && !account.mock && account.cloudId !== null && config !== null;
}

/** No real remote is reachable without credentials — a deterministic, per-repository local bare repo stands in, auto-bootstrapped by `LocalGitCodingRuntimeProvider` on first use. */
function localRemotePath(repositoryId: string): string {
  return join(tmpdir(), 'pulseos-local-git-remotes', repositoryId);
}

function preview(text: string): string {
  return text.length <= MAX_STEP_PREVIEW ? text : `${text.slice(0, MAX_STEP_PREVIEW)}\n...[truncated]`;
}

function stepFromCommand(
  ids: AgentJobRuntimeDeps['ids'],
  type: 'COMMAND' | 'TEST_RUN',
  description: string,
  result: CommandResult,
  now: Date,
) {
  return {
    id: ids.next('step'),
    type,
    description,
    command: [result.command, ...result.args].join(' '),
    exitCode: result.exitCode,
    durationMs: result.durationMs,
    outputPreview: preview(`${result.stdout}\n${result.stderr}`.trim()),
    artifactRef: null,
    occurredAt: now,
  };
}

function failed(errorMessage: string, retryable: boolean): ExecutorOutcome {
  return { kind: 'FAILED', errorMessage, retryable };
}

/**
 * The Developer Agent's execution half (§77, Milestone 16) — applies the
 * `CodeChangePlan` `startCodingAssignment` (`@pulseos/ai`) already
 * generated and stored on the job payload, in an isolated workspace, then
 * pauses for human approval before the pull request itself is opened.
 *
 * Deliberately does everything workspace-related — provision, apply,
 * scan, validate, commit, push, teardown — in one pass, never resumed
 * mid-workspace: a temp directory from a crashed attempt is not something
 * a fresh worker (possibly a different machine) can pick back up, unlike
 * the durable state `AgentJob` itself carries. Once the branch is pushed,
 * the workspace is torn down immediately — the branch is now durable on
 * the remote regardless of this workspace's lifetime — and only a
 * lightweight `createPullRequest` REST call remains for the resumed half,
 * which needs no workspace at all.
 */
export const executeCodingAssignment: AgentJobExecutor = async (
  deps: AgentJobRuntimeDeps,
  { job, ctx, checkpoint },
) => {
  const codingRunId = job.payload['codingRunId'];
  const workItemId = job.payload['workItemId'];
  const repositoryId = job.payload['repositoryId'];
  const agentRunId = job.payload['agentRunId'];
  const codePlan = job.payload['codePlan'] as CodeChangePlan | undefined;

  if (
    typeof codingRunId !== 'string' ||
    typeof workItemId !== 'string' ||
    typeof repositoryId !== 'string' ||
    typeof agentRunId !== 'string' ||
    codePlan === undefined
  ) {
    return failed('Missing codingRunId/workItemId/repositoryId/agentRunId/codePlan in job payload', false);
  }

  const approvalCheckpoint = job.checkpoints.find((entry) => entry.label === 'approval-requested');

  // --- Resume path: workspace already ran; only the PR itself remains. ---
  if (approvalCheckpoint !== undefined) {
    const approvalId = String(approvalCheckpoint.data['approvalId']);
    const approval = await deps.ai.approvals.findById(ctx, approvalId);

    if (approval === null || approval.status !== 'APPROVED') {
      return { kind: 'WAITING_APPROVAL', approvalId };
    }

    let codingRun = await deps.codingRuns.findById(ctx, codingRunId);
    if (codingRun === null) return failed(`Coding run ${codingRunId} not found`, false);

    const repository = await deps.github.repositories.findById(ctx, codingRun.repositoryId);
    if (repository === null) {
      return failed(`Repository ${codingRun.repositoryId} is no longer connected`, false);
    }

    const payload = approval.payload as {
      title?: unknown;
      body?: unknown;
      commitSha?: unknown;
      diffSummary?: unknown;
    };
    const title = typeof payload.title === 'string' ? payload.title : codePlan.commitMessage;
    const body = typeof payload.body === 'string' ? payload.body : codePlan.summary;
    const commitSha = typeof payload.commitSha === 'string' ? payload.commitSha : '';
    const diffSummary = typeof payload.diffSummary === 'string' ? payload.diffSummary : codePlan.summary;

    const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'GITHUB');
    const config = readGitHubAppConfig();
    const isReal = isRealGitHubConnection(account, config);
    const github = getGitHubService(account, config);

    const targetRepositoryId = isReal ? repository.fullName : repository.id;
    const branchName = codingRun.branchName; // captured once — a `let`-narrowed reference inside the closure below can't see past reassignment

    // §82 (Milestone 21): a resumed job that already opened this PR on a
    // prior attempt — the worker crashed before this job's own
    // `SUCCEEDED` status was durably persisted, so an orphaned-lease
    // pickup re-ran this resume path — hits GitHub's own real branch
    // uniqueness (a 422) rather than opening a second PR. That is
    // success, not a failure: look the real PR back up by branch and
    // continue, instead of retrying (and eventually dead-lettering) a
    // job whose real-world action already happened.
    let pr: PullRequest;
    try {
      pr = await github.createPullRequest({
        repositoryId: targetRepositoryId,
        title,
        body,
        headBranch: branchName,
        baseBranch: codingRun.baseBranch,
      });
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== 'github.pull_request_already_exists') throw error;

      const existing = (await github.listPullRequests(targetRepositoryId)).find(
        (candidate) => candidate.headRef === branchName,
      );
      if (existing === undefined) throw error;

      pr = existing;
    }

    const snapshot = createPullRequestSnapshot({
      id: deps.ids.next('pr'),
      organizationId: ctx.organizationId,
      repositoryId: repository.id,
      number: pr.number,
      title: pr.title,
      url: pr.url,
      state: 'OPEN',
      headBranch: pr.headRef,
      authorLogin: pr.authorLogin,
      now: deps.clock.now(),
    });
    await deps.github.pullRequestSnapshots.create(ctx, snapshot);

    const workItem = await deps.work.workItems.findById(ctx, workItemId);
    if (workItem !== null) {
      const linked = addExternalLink(
        workItem,
        { type: 'GITHUB_PULL_REQUEST', externalId: String(pr.number), url: pr.url },
        deps.clock.now(),
      );
      if (linked !== workItem) await deps.work.workItems.update(ctx, linked);
    }

    codingRun = proposePullRequestForCodingRun(
      codingRun,
      { commitSha, pullRequestNumber: pr.number, pullRequestUrl: pr.url, diffSummary },
      deps.clock.now(),
    );
    await deps.codingRuns.update(ctx, codingRun);

    await deps.ai.auditLog.create(
      ctx,
      createAuditLogEntry({
        id: deps.ids.next('audit'),
        organizationId: ctx.organizationId,
        agentRunId,
        agentName: 'agent-job-runtime',
        actionType: 'code.proposePullRequest',
        targetType: 'WorkItem',
        targetId: workItemId,
        result: 'SUCCESS',
        detail: `Opened PR #${pr.number} for coding run ${codingRun.id}`,
        correlationId: job.correlationId,
        now: deps.clock.now(),
      }),
    );

    const run = await deps.ai.agentRuns.findById(ctx, agentRunId);
    if (run !== null && run.status === 'RUNNING') {
      await deps.ai.agentRuns.update(
        ctx,
        completeAgentRun(run, { result: `Opened PR #${pr.number}`, now: deps.clock.now() }),
      );
    }

    return { kind: 'SUCCEEDED', result: { codingRunId: codingRun.id, pullRequestNumber: pr.number, pullRequestUrl: pr.url } };
  }

  // --- First pass: provision, apply, validate, commit, push, teardown. ---
  let codingRun = await deps.codingRuns.findById(ctx, codingRunId);
  if (codingRun === null) return failed(`Coding run ${codingRunId} not found`, false);

  if (codingRun.repositoryId !== repositoryId) {
    return failed(`Job repository ${repositoryId} does not match coding run's repository`, false);
  }

  const repository = await deps.github.repositories.findById(ctx, repositoryId);
  if (repository === null) {
    return failed(`Repository ${repositoryId} is not connected to this organization`, false);
  }

  const secretyFile = codePlan.files.find(
    (file) => containsLikelySecret(file.content) || containsLikelySecret(file.path),
  );
  if (secretyFile !== undefined) {
    codingRun = recordCodingRunStep(
      codingRun,
      {
        id: deps.ids.next('step'),
        type: 'SECURITY_SCAN',
        description: `Blocked: secret-shaped content detected in ${secretyFile.path}`,
        command: null,
        exitCode: null,
        durationMs: 0,
        outputPreview: 'A proposed file matched a secret pattern and was never written to disk.',
        artifactRef: null,
        occurredAt: deps.clock.now(),
      },
      deps.clock.now(),
    );
    codingRun = transitionCodingRun(codingRun, 'FAILED', deps.clock.now());
    await deps.codingRuns.update(ctx, codingRun);
    return failed(`Refused to apply plan: secret-shaped content in ${secretyFile.path}`, false);
  }

  codingRun = transitionCodingRun(codingRun, 'PROVISIONING', deps.clock.now());
  await deps.codingRuns.update(ctx, codingRun);

  const account = await deps.integrations.integrationAccounts.findByProvider(ctx, 'GITHUB');
  const config = readGitHubAppConfig();
  const isReal = isRealGitHubConnection(account, config);

  // Real path: mint a token scoped to this one repository only, embedded
  // in the clone URL exactly as GitHub App auth expects — "short-lived,
  // least-privilege repository credentials for the specific assignment"
  // (§77). Local path (what actually runs in this environment): a
  // deterministic local bare repo stands in, same reasoning as every
  // other real-vs-local adapter pair here.
  let mintedToken: string | null = null;
  let cloneUrl = localRemotePath(repository.id);

  if (isReal && account !== null && account.cloudId !== null && config !== null) {
    const installationToken = await exchangeForInstallationToken(config.appId, config.privateKeyPem, account.cloudId, {
      repositories: [repository.name],
      permissions: { contents: 'write', pull_requests: 'write' },
    });
    mintedToken = installationToken.token;
    cloneUrl = `https://x-access-token:${mintedToken}@github.com/${repository.fullName}.git`;
  }

  const workspace = await deps.codingRuntime.provisionWorkspace({
    runId: codingRun.id,
    cloneUrl,
    baseBranch: codingRun.baseBranch,
    branchName: codingRun.branchName,
    timeoutMs: WORKSPACE_TIMEOUT_MS,
    secretsToRedact: mintedToken !== null ? [mintedToken] : [],
  });

  codingRun = recordCodingRunStep(
    codingRun,
    {
      id: deps.ids.next('step'),
      type: 'PLAN',
      description: `Provisioned workspace on branch "${codingRun.branchName}" (${isReal ? 'real' : 'local'} runtime).`,
      command: null,
      exitCode: null,
      durationMs: 0,
      outputPreview: '',
      artifactRef: null,
      occurredAt: deps.clock.now(),
    },
    deps.clock.now(),
  );
  codingRun = transitionCodingRun(codingRun, 'RUNNING', deps.clock.now());
  await deps.codingRuns.update(ctx, codingRun);

  await deps.codingRuntime.applyFileChanges(
    workspace,
    codePlan.files.map((file) => ({
      path: file.path,
      content: file.changeType === 'DELETED' ? null : file.content,
      changeType: file.changeType,
    })),
  );

  codingRun = recordCodingRunStep(
    codingRun,
    {
      id: deps.ids.next('step'),
      type: 'FILE_CHANGE',
      description: `Applied ${codePlan.files.length} file change(s).`,
      command: null,
      exitCode: null,
      durationMs: 0,
      outputPreview: codePlan.files.map((file) => `${file.changeType} ${file.path}`).join('\n'),
      artifactRef: null,
      occurredAt: deps.clock.now(),
    },
    deps.clock.now(),
  );

  const teardown = async (): Promise<void> => {
    await deps.codingRuntime.teardownWorkspace(workspace);
    // Best-effort: teardown must proceed either way (see revokeInstallationToken's own doc comment).
    if (mintedToken !== null) await revokeInstallationToken(mintedToken).catch(() => false);
  };

  const hasPackageJson = await deps.codingRuntime.runCommand(workspace, 'git', ['ls-files', 'package.json']);
  if (hasPackageJson.stdout.trim().length > 0) {
    const test = await deps.codingRuntime.runCommand(workspace, 'npm', ['test']);
    codingRun = recordCodingRunStep(
      codingRun,
      stepFromCommand(deps.ids, 'TEST_RUN', 'npm test', test, deps.clock.now()),
      deps.clock.now(),
    );

    if (test.exitCode !== 0) {
      await teardown();
      codingRun = transitionCodingRun(codingRun, 'FAILED', deps.clock.now());
      await deps.codingRuns.update(ctx, codingRun);
      return failed(`npm test failed (exit ${test.exitCode ?? 'timeout'})`, false);
    }
  }

  const diff = await deps.codingRuntime.diff(workspace);
  codingRun = recordChangedFiles(codingRun, diff.changedFiles, deps.clock.now());

  if (diff.changedFiles.length === 0) {
    await teardown();
    codingRun = transitionCodingRun(codingRun, 'FAILED', deps.clock.now());
    await deps.codingRuns.update(ctx, codingRun);
    return failed('No changes to commit after applying the plan', false);
  }

  const push = await deps.codingRuntime.commitAndPush(workspace, codePlan.commitMessage);
  await teardown();

  const approval = await deps.ai.approvals.create(
    ctx,
    requestApproval({
      id: deps.ids.next('appr'),
      organizationId: ctx.organizationId,
      actionType: 'code.proposePullRequest',
      requestedByAgent: 'agent-job-runtime',
      agentRunId,
      targetType: 'WorkItem',
      targetId: workItemId,
      payload: {
        jobId: job.id,
        codingRunId: codingRun.id,
        title: codePlan.commitMessage,
        body: `${codePlan.summary}\n\n${diff.summary}`,
        commitSha: push.commitSha,
        diffSummary: diff.summary,
      },
      now: deps.clock.now(),
    }),
  );

  codingRun = requestCodingRunApproval(codingRun, approval.id, deps.clock.now());
  await deps.codingRuns.update(ctx, codingRun);

  await checkpoint('approval-requested', { approvalId: approval.id });

  return { kind: 'WAITING_APPROVAL', approvalId: approval.id };
};
