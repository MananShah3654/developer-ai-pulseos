/**
 * @pulseos/database
 *
 * Repository interfaces and their implementations. Business logic depends on
 * the interfaces in ./repositories, never on a concrete database (§6.1) —
 * swapping Firestore for Postgres later must not touch a service.
 */

export * from './firestore/ai-converters';
export * from './firestore/converters';
export * from './firestore/document-converters';
export * from './firestore/firestore-ai-repositories';
export * from './firestore/firestore-client';
export * from './firestore/firestore-document-repositories';
export * from './firestore/firestore-github-repositories';
export * from './firestore/firestore-integration-repositories';
export * from './firestore/firestore-meeting-repositories';
export * from './firestore/firestore-repositories';
export * from './firestore/firestore-work-repositories';
export * from './firestore/github-converters';
export * from './firestore/integration-converters';
export * from './firestore/meeting-converters';
export * from './firestore/work-converters';
export * from './in-memory/in-memory-ai-repositories';
export * from './in-memory/in-memory-document-repositories';
export * from './in-memory/in-memory-github-repositories';
export * from './in-memory/in-memory-integration-repositories';
export * from './in-memory/in-memory-meeting-repositories';
export * from './in-memory/in-memory-repositories';
export * from './in-memory/in-memory-work-repositories';
export * from './repositories/ai-ports';
export * from './repositories/document-ports';
export * from './repositories/github-ports';
export * from './repositories/integration-ports';
export * from './repositories/meeting-ports';
export * from './repositories/ports';
export * from './repositories/work-ports';
