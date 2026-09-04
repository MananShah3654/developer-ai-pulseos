import 'server-only';

import type { ServiceDeps, WorkServiceDeps } from '@pulseos/application';
import { systemClock, uuidIdGenerator } from '@pulseos/application';
import { EnvSecretStore, type SecretStore } from '@pulseos/auth';
import {
  type AgentJobRepository,
  type AgentRepositories,
  type AiRepositories,
  type CodingRunRepository,
  createFirestoreAgentJobRepositories,
  createFirestoreAgentRepositories,
  createFirestoreAiRepositories,
  createFirestoreCodingRunRepositories,
  createFirestoreDocumentRepositories,
  createFirestoreGitHubRepositories,
  createFirestoreGoalRepositories,
  createFirestoreIntegrationRepositories,
  createFirestoreMeetingRepositories,
  createFirestoreRepositories,
  createFirestoreWorkRepositories,
  type DocumentRepositories,
  type GitHubRepositories,
  type GoalRepositories,
  getRateLimiter,
  type IntegrationRepositories,
  type KnowledgeRepositories,
  type MeetingRepositories,
  type OrganizationBudgetRepository,
  type RateLimiter,
  createFirestoreKnowledgeRepositories,
  createFirestoreOrganizationBudgetRepository,
  createFirestoreWorkGraphRepositories,
  type WorkGraphRepositories,
} from '@pulseos/database';
import {
  type AIModelProvider,
  getAIModelProvider,
  MockTranscriptionProvider,
  type TranscriptionProvider,
} from '@pulseos/ai';
import { type EventPublisher, getQueueProvider, InProcessEventPublisher, type QueueProvider } from '@pulseos/events';
import { type CodingRuntimeProvider, LocalGitCodingRuntimeProvider } from '@pulseos/integrations-coding-runtime';
import { getObjectStorage, type ObjectStorage } from '@pulseos/storage';

/**
 * The composition root for server-side code.
 *
 * Route handlers resolve their dependencies here rather than importing
 * repositories directly, which keeps the wiring in one place and lets tests
 * substitute in-memory repositories for the whole graph.
 *
 * The returned object satisfies ServiceDeps, WorkServiceDeps, and — since
 * Milestone 5 — `@pulseos/ai`'s `AskAiDeps`/`WriteOrchestratorDeps`
 * structurally, so a handler can pass it to any of them without knowing
 * which repositories a given service reaches for.
 *
 * `server-only` makes importing this from a client component a build error —
 * the repositories use the Firebase Admin SDK, which bypasses Firestore
 * security rules.
 */

export type AppDeps = ServiceDeps &
  WorkServiceDeps & {
    ai: AiRepositories;
    integrations: IntegrationRepositories;
    github: GitHubRepositories;
    documents: DocumentRepositories;
    meetings: MeetingRepositories;
    agents: AgentRepositories;
    goals: GoalRepositories;
    agentJobs: AgentJobRepository;
    codingRuns: CodingRunRepository;
    codingRuntime: CodingRuntimeProvider;
    workGraph: WorkGraphRepositories;
    knowledge: KnowledgeRepositories;
    organizationBudgets: OrganizationBudgetRepository;
    provider: AIModelProvider;
    transcription: TranscriptionProvider;
    secrets: SecretStore;
    events: EventPublisher;
    storage: ObjectStorage;
    rateLimiter: RateLimiter;
    queue: QueueProvider;
  };

let deps: AppDeps | undefined;

export function getServiceDeps(): AppDeps {
  deps ??= {
    repos: createFirestoreRepositories(),
    work: createFirestoreWorkRepositories(),
    ai: createFirestoreAiRepositories(),
    integrations: createFirestoreIntegrationRepositories(),
    github: createFirestoreGitHubRepositories(),
    documents: createFirestoreDocumentRepositories(),
    meetings: createFirestoreMeetingRepositories(),
    agents: createFirestoreAgentRepositories(),
    goals: createFirestoreGoalRepositories(),
    agentJobs: createFirestoreAgentJobRepositories().agentJobs,
    codingRuns: createFirestoreCodingRunRepositories().codingRuns,
    codingRuntime: new LocalGitCodingRuntimeProvider(),
    workGraph: createFirestoreWorkGraphRepositories(),
    knowledge: createFirestoreKnowledgeRepositories(),
    organizationBudgets: createFirestoreOrganizationBudgetRepository(),
    clock: systemClock,
    ids: uuidIdGenerator,
    provider: getAIModelProvider(),
    // No real transcription vendor is configured anywhere (see
    // transcription-provider.ts) — the mock is the only adapter that exists.
    transcription: new MockTranscriptionProvider(),
    secrets: new EnvSecretStore(),
    events: new InProcessEventPublisher(),
    storage: getObjectStorage(),
    rateLimiter: getRateLimiter(),
    queue: getQueueProvider(),
  };

  return deps;
}
