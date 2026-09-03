import { describe, expect, it } from 'vitest';

import { MockGitHubService } from '../mock-github-service';

/**
 * MILESTONE 16 REQUIRED TEST: duplicate PR creation is refused — a
 * Developer Agent's coding run must never end up with two open pull
 * requests for the same branch, even if the resume path somehow ran
 * twice (§77's own negative-test list).
 */
describe('MockGitHubService.createPullRequest', () => {
  it('creates a real PullRequest record with an incrementing number', async () => {
    const github = new MockGitHubService();

    const pr = await github.createPullRequest({
      repositoryId: 'repo_demo',
      title: 'docs: track work item',
      body: 'Draft change.',
      headBranch: 'pulseos/agent/run_1',
      baseBranch: 'main',
    });

    expect(pr.number).toBe(1);
    expect(pr.state).toBe('open');
    expect(pr.headRef).toBe('pulseos/agent/run_1');

    const listed = await github.listPullRequests('repo_demo');
    expect(listed).toHaveLength(1);
  });

  it('refuses a second pull request from the same branch', async () => {
    const github = new MockGitHubService();

    await github.createPullRequest({
      repositoryId: 'repo_demo',
      title: 'First PR',
      body: '',
      headBranch: 'pulseos/agent/run_1',
      baseBranch: 'main',
    });

    await expect(
      github.createPullRequest({
        repositoryId: 'repo_demo',
        title: 'Second PR, same branch',
        body: '',
        headBranch: 'pulseos/agent/run_1',
        baseBranch: 'main',
      }),
    ).rejects.toThrow(/already exists/);
  });

  it('allows a second PR from a different branch', async () => {
    const github = new MockGitHubService();

    await github.createPullRequest({
      repositoryId: 'repo_demo',
      title: 'First PR',
      body: '',
      headBranch: 'pulseos/agent/run_1',
      baseBranch: 'main',
    });
    const second = await github.createPullRequest({
      repositoryId: 'repo_demo',
      title: 'Second PR',
      body: '',
      headBranch: 'pulseos/agent/run_2',
      baseBranch: 'main',
    });

    expect(second.number).toBe(2);
  });
});
