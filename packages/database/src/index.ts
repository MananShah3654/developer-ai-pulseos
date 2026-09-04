import 'server-only';

/**
 * @pulseos/database
 *
 * Repository interfaces and their implementations. Business logic depends on
 * the interfaces in ./repositories, never on a concrete database (§6.1) —
 * swapping Firestore for Postgres later must not touch a service.
 *
 * The `server-only` import above (§52) turns an accidental client-component
 * import into a build-time failure rather than relying on the Admin SDK's
 * Node built-ins to fail the browser bundle incidentally.
 */

export * from './firestore/agent-converters';
export * from './firestore/agent-job-converters';
export * from './firestore/ai-converters';
export * from './firestore/coding-run-converters';
export * from './firestore/converters';
export * from './firestore/document-converters';
export * from './firestore/firestore-agent-job-repository';
export * from './firestore/firestore-agent-repositories';
export * from './firestore/firestore-ai-repositories';
export * from './firestore/firestore-client';
export * from './firestore/firestore-coding-run-repository';
export * from './firestore/firestore-document-repositories';
export * from './firestore/firestore-github-repositories';
export * from './firestore/firestore-goal-repositories';
export * from './firestore/firestore-integration-repositories';
export * from './firestore/firestore-knowledge-repositories';
export * from './firestore/firestore-meeting-repositories';
export * from './firestore/firestore-organization-budget-repository';
export * from './firestore/firestore-repositories';
export * from './firestore/firestore-work-graph-repositories';
export * from './firestore/firestore-work-repositories';
export * from './firestore/github-converters';
export * from './firestore/goal-converters';
export * from './firestore/integration-converters';
export * from './firestore/knowledge-converters';
export * from './firestore/meeting-converters';
export * from './firestore/organization-budget-converters';
export * from './firestore/work-converters';
export * from './firestore/work-graph-converters';
export * from './in-memory/in-memory-agent-job-repository';
export * from './in-memory/in-memory-agent-repositories';
export * from './in-memory/in-memory-ai-repositories';
export * from './in-memory/in-memory-coding-run-repository';
export * from './in-memory/in-memory-document-repositories';
export * from './in-memory/in-memory-github-repositories';
export * from './in-memory/in-memory-goal-repositories';
export * from './in-memory/in-memory-integration-repositories';
export * from './in-memory/in-memory-knowledge-repositories';
export * from './in-memory/in-memory-meeting-repositories';
export * from './in-memory/in-memory-organization-budget-repository';
export * from './in-memory/in-memory-repositories';
export * from './in-memory/in-memory-work-graph-repositories';
export * from './in-memory/in-memory-work-repositories';
export * from './rate-limit/firestore-rate-limiter';
export * from './rate-limit/in-memory-rate-limiter';
export * from './rate-limit/rate-limiter';
export * from './rate-limit/select-rate-limiter';
export * from './repositories/agent-job-ports';
export * from './repositories/agent-ports';
export * from './repositories/ai-ports';
export * from './repositories/coding-run-ports';
export * from './repositories/document-ports';
export * from './repositories/github-ports';
export * from './repositories/goal-ports';
export * from './repositories/integration-ports';
export * from './repositories/knowledge-ports';
export * from './repositories/meeting-ports';
export * from './repositories/organization-budget-ports';
export * from './repositories/ports';
export * from './repositories/work-graph-ports';
export * from './repositories/work-ports';
