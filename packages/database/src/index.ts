/**
 * @pulseos/database
 *
 * Repository interfaces and their implementations. Business logic depends on
 * the interfaces in ./repositories/ports, never on a concrete database
 * (§6.1) — swapping Firestore for Postgres later must not touch a service.
 */

export * from './firestore/converters';
export * from './firestore/firestore-client';
export * from './firestore/firestore-repositories';
export * from './in-memory/in-memory-repositories';
export * from './repositories/ports';
